#!/usr/bin/env bash
# Release consistency (pre-push): one version everywhere and a committed bundle that matches the sources.
#   1. manifest.json, pyproject.toml and frontend/package.json carry the same version
#   2. when HEAD is tagged (v1.2.3 or 1.2.3), the tag equals that version
#   3. a fresh build of frontend/ into a temp dir equals custom_components/artframe_studio/frontend (diff -rq)
# Usage: scripts/verify-release.sh [--meta-only]   (--meta-only skips the build, steps 1 and 2 only)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
fail() { echo "verify-release: $*" >&2; exit 1; }

manifest=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' custom_components/artframe_studio/manifest.json)
pyproject=$(python3 -c 'import tomllib,sys; print(tomllib.load(open(sys.argv[1],"rb"))["project"]["version"])' pyproject.toml)
package=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["version"])' frontend/package.json)
[ "$manifest" = "$pyproject" ] && [ "$manifest" = "$package" ] ||
  fail "versions differ: manifest.json $manifest, pyproject.toml $pyproject, frontend/package.json $package"

for tag in $(git tag --points-at HEAD); do
  case "$tag" in
    v[0-9]* | [0-9]*) [ "${tag#v}" = "$manifest" ] || fail "tag $tag on HEAD does not match version $manifest" ;;
  esac
done
echo "verify-release: version $manifest consistent"

[ "${1:-}" = "--meta-only" ] && exit 0

[ -d frontend/node_modules ] || fail "frontend/node_modules missing; run: (cd frontend && npm ci)"
if [ -n "$(git status --porcelain -- frontend custom_components/artframe_studio/frontend)" ]; then
  echo "verify-release: WARNING uncommitted changes under frontend/; the build reflects the working tree" >&2
fi
out=$(mktemp -d)
trap 'rm -r "$out"' EXIT
(cd frontend && npx vite build --outDir "$out" --emptyOutDir --logLevel error >/dev/null)
if ! diff -rq "$out" custom_components/artframe_studio/frontend; then
  fail "the committed bundle differs from a fresh build; run (cd frontend && npm run build) and commit the bundle"
fi
echo "verify-release: committed bundle equals a fresh build"
