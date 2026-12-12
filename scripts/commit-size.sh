#!/usr/bin/env bash
# Commit size bound (T4): warns for every commit in a range that changes more than 400 lines, counted with
# rename detection and without the committed bundle and lockfiles. A commit whose body says "Size reason:" is
# accepted. Warns only (exit 0); the bound is ratcheted to a failure later.
# Usage: scripts/commit-size.sh <rev-range>   e.g. origin/main..HEAD
set -euo pipefail
range="${1:?usage: commit-size.sh <rev-range>}"
limit="${COMMIT_SIZE_LIMIT:-400}"
warned=0
for sha in $(git rev-list --no-merges "$range"); do
  lines=$(git diff-tree --no-commit-id -r -M --numstat "$sha" -- . \
    ':(exclude)custom_components/artframe_studio/frontend' ':(exclude)*package-lock.json' ':(exclude)*.lock' |
    awk '$1 != "-" { n += $1 + $2 } END { print n + 0 }')
  if [ "$lines" -gt "$limit" ] && ! git log -1 --format=%b "$sha" | grep -q '^Size reason:'; then
    echo "commit-size: WARNING $(git log -1 --format='%h %s' "$sha"): $lines lines (bound $limit, add 'Size reason:' to the body or split it)" >&2
    warned=$((warned + 1))
  fi
done
[ "$warned" -eq 0 ] && echo "commit-size: ok"
exit 0
