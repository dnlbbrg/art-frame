#!/usr/bin/env bash
# Deploy the committed integration (HEAD) into the local test Home Assistant and wait until it answers.
# The test HA drives the real frames: deploy only what may run against them, never a mutating test.
#
# Usage: scripts/deploy-test-ha.sh [--dry-run] [--worktree] [config-dir] [container] [url]
#   --worktree  deploy the working tree instead of HEAD (allows uncommitted changes)
#   --dry-run   run every guard, print what would happen, change nothing (no rsync, no restart)
#
# Guards before rsync --delete: the config dir ends in art-frame-studio-dev/config and is a mount of the container.
# After the restart the served panel entry must equal the deployed one (sha-256), and the integration's own log
# lines must hold no ERROR (token= and password= values are redacted in what is printed).
set -euo pipefail

dry_run=0
worktree=0
positional=()
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=1 ;;
    --worktree) worktree=1 ;;
    -*) echo "deploy-test-ha: unknown option $arg" >&2; exit 2 ;;
    *) positional+=("$arg") ;;
  esac
done
CONFIG="${positional[0]:-$HOME/Projects/art-frame-studio-dev/config}"
CONTAINER="${positional[1]:-artframe-ha}"
URL="${positional[2]:-http://localhost:8124/}"
TARGET="$CONFIG/custom_components/artframe_studio"
ENTRY="custom_components/artframe_studio/frontend/artframe-studio.js"

fail() { echo "deploy-test-ha: $*" >&2; exit 1; }
cd "$(git rev-parse --show-toplevel)"

# 1. The target is the dev HA's config, never another directory that rsync --delete would empty.
case "${CONFIG%/}" in
  */art-frame-studio-dev/config) ;;
  *) fail "config dir $CONFIG does not end in art-frame-studio-dev/config; refusing rsync --delete" ;;
esac
config_real=$(cd "$CONFIG" 2>/dev/null && pwd -P) || fail "config dir $CONFIG does not exist"
mounts=$(docker inspect --format '{{range .Mounts}}{{.Source}}{{"\n"}}{{end}}' "$CONTAINER") ||
  fail "container $CONTAINER not found"
mounted=0
while IFS= read -r source; do
  [ -n "$source" ] || continue
  source_real=$(cd "$source" 2>/dev/null && pwd -P || echo "$source")
  [ "$source_real" = "$config_real" ] && mounted=1
done <<<"$mounts"
[ "$mounted" = 1 ] || fail "container $CONTAINER does not mount $CONFIG; refusing to deploy into it"

# 2. HEAD is what gets deployed; uncommitted changes would be silently left out.
if [ "$worktree" = 0 ] && [ -n "$(git status --porcelain -- custom_components)" ]; then
  fail "uncommitted changes under custom_components; commit them or pass --worktree"
fi

# 2b. The committed bundle keeps its size budget: a failing check must stop the deploy, not scroll past it.
if [ -f frontend/scripts/check-bundle.mjs ]; then
  (cd frontend && node scripts/check-bundle.mjs) || fail "the bundle check failed; trim the bundle, never raise the budget"
fi

SHA="$(git rev-parse --short HEAD)"
[ "$worktree" = 1 ] && SHA="$SHA+worktree"
if [ "$dry_run" = 1 ]; then
  echo "deploy-test-ha: dry run ok: would deploy $SHA into $TARGET and restart $CONTAINER ($URL)"
  exit 0
fi

TMP="$(mktemp -d)"
trap 'rm -r "$TMP"' EXIT
if [ "$worktree" = 1 ]; then
  mkdir -p "$TMP/custom_components"
  cp -R custom_components/artframe_studio "$TMP/custom_components/"
  find "$TMP" -name __pycache__ -type d -prune -exec rm -r {} +
else
  git archive HEAD custom_components/artframe_studio | tar -x -C "$TMP"
fi
rsync -a --delete "$TMP/custom_components/artframe_studio/" "$TARGET/"
docker restart "$CONTAINER" >/dev/null
for _ in $(seq 1 60); do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$URL")" = 200 ] && break
  sleep 3
done
sleep 15
echo "deployed $SHA"

# 3. The served panel entry is the one just deployed (static files need no login).
want=$(shasum -a 256 <"$TMP/$ENTRY" | cut -d' ' -f1)
got=$(curl -sf "${URL%/}/artframe_studio_static/artframe-studio.js" | shasum -a 256 | cut -d' ' -f1) ||
  fail "panel entry not served at ${URL%/}/artframe_studio_static/artframe-studio.js"
[ "$want" = "$got" ] || fail "served panel entry differs from the deployed one (old cache or failed copy)"

# 4. Errors of this integration only; secrets are redacted, never dropped with the line.
errors=$(docker logs --since 2m "$CONTAINER" 2>&1 | grep -F "custom_components.artframe_studio" | grep -E "ERROR" |
  perl -pe 's/(token|password)=[^\s&,;]+/$1=<redacted>/gi' || true)
if [ -n "$errors" ]; then
  echo "$errors" >&2
  fail "errors in the log after restart"
fi
