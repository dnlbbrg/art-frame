#!/usr/bin/env bash
# Push gate, the contract of .githooks/pre-push: release consistency, private data and secrets over what leaves the
# machine, dependency advisories, commit size, and the complete pytest suite (the `exhaustive` products and state
# machines the commit gate skips, on 6 workers, about 3 minutes). Reads the pre-push ranges from stdin
# ("<local ref> <local sha> <remote ref> <remote sha>" per line). Network steps are fail-open offline.
# Usage: scripts/gate-push.sh < ranges   (without stdin: origin/main..HEAD, or HEAD when there is no origin)
set -euo pipefail
unset $(git rev-parse --local-env-vars)
cd "$(git rev-parse --show-toplevel)"

ZERO=0000000000000000000000000000000000000000
step() {
  local name="$1" start=$SECONDS
  shift
  if ! "$@"; then echo "gate-push: FAILED $name" >&2; exit 1; fi
  echo "gate-push: $name ok ($((SECONDS - start)) s)"
}
warn() { echo "gate-push: WARNING $*" >&2; }

# Ranges being pushed. A new branch is compared against what the remote already has.
ranges=()
if [ ! -t 0 ]; then
  while read -r _ local_sha _ remote_sha; do
    [ "$local_sha" = "$ZERO" ] && continue # a deleted ref pushes nothing
    if [ "$remote_sha" = "$ZERO" ]; then ranges+=("$local_sha --not --remotes"); else ranges+=("$remote_sha..$local_sha"); fi
  done
fi
if [ ${#ranges[@]} -eq 0 ]; then
  if git rev-parse -q --verify origin/main >/dev/null; then ranges=("origin/main..HEAD"); else ranges=("HEAD"); fi
fi

step "verify-release" scripts/verify-release.sh
step "private-scan" node scripts/private-scan.mjs --tree
if command -v gitleaks >/dev/null; then
  for r in "${ranges[@]}"; do
    step "gitleaks $r" gitleaks git --redact --no-banner --log-level warn -c .gitleaks.toml --log-opts="$r" .
  done
else
  warn "gitleaks not installed (brew install gitleaks); pushed commits not scanned"
fi
step "allowlist expiry" node scripts/check-allowlist-expiry.mjs

# npm audit over all dependencies (dev included), judged against quality/npm-audit-allow.json.
# Known item: a dev-only critical in tinypool (vitest worker pool), not shipped in the bundle.
# npm audit exits 1 whenever it lists any advisory; the judgement is npm-audit-gate's.
report=$(cd frontend && npm audit --json 2>/dev/null || true)
audit_status=0
node scripts/npm-audit-gate.mjs <<<"$report" || audit_status=$?
case $audit_status in
  0) ;;
  2) warn "npm audit gave no report (offline?); skipped" ;;
  *) echo "gate-push: FAILED npm audit" >&2; exit 1 ;;
esac

if command -v osv-scanner >/dev/null; then
  osv=$(osv-scanner scan source --config quality/osv-scanner.toml --lockfile frontend/package-lock.json 2>&1) && echo "gate-push: osv-scanner ok" || {
    if grep -qiE 'dial tcp|no such host|connection refused|timeout' <<<"$osv"; then warn "osv-scanner offline; skipped"
    else echo "$osv" | tail -20 >&2; echo "gate-push: FAILED osv-scanner" >&2; exit 1; fi
  }
else
  warn "osv-scanner not installed (brew install osv-scanner); lockfile advisories only from npm audit"
fi

# Python advisories of the test environment. orjson is pinned by Home Assistant core, not by this integration.
site=$(ls -d .venv/lib/python3.14/site-packages 2>/dev/null || true)
if command -v uvx >/dev/null && [ -n "$site" ]; then
  ignore=()
  for id in $(python3 -c 'import json; print(" ".join(a["id"] for a in json.load(open("quality/pip-audit-allow.json"))["allow"]))'); do
    ignore+=(--ignore-vuln "$id")
  done
  pa=$(uvx --python 3.14 pip-audit --progress-spinner off --path "$site" "${ignore[@]}" 2>&1) && echo "gate-push: pip-audit ok" || {
    if grep -qiE 'connection|resolve|timed out|offline' <<<"$pa"; then warn "pip-audit offline; skipped"
    else echo "$pa" | tail -20 >&2; warn "pip-audit reports advisories in the test environment (fail-open: Home Assistant core pins these)"; fi
  }
else
  warn "uvx or .venv missing; pip-audit skipped"
fi

for r in "${ranges[@]}"; do
  # shellcheck disable=SC2086 # a range may be "<sha> --not --remotes"
  scripts/commit-size.sh $r
done

# The slow step last: every case, the `exhaustive` ones included.
[ -x .venv/bin/pytest ] || { echo "gate-push: .venv missing; run: python3.14 -m venv .venv && .venv/bin/pip install -r requirements_test.txt" >&2; exit 1; }
step "pytest (complete)" .venv/bin/pytest -q -p no:cacheprovider -n 6
echo "gate-push: all ok ($SECONDS s)"
