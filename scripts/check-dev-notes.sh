#!/usr/bin/env bash
# Development notes (decisions, specs, QA reports, measurements, agent instructions) live outside this repository,
# in the sibling notes repository: none of them may be tracked here, and no tracked file may link to one.
# Usage: scripts/check-dev-notes.sh [repo-dir]
set -euo pipefail
cd "${1:-$(git rev-parse --show-toplevel)}"
NOTES='^([A-Z]+\.md|docs/(decisions|components|threat-model|release-checklist|identity-map)\.md|docs/(specs|superpowers|qa|measurements)/)'
USER_DOCS='^(README|MANUAL|CHANGELOG|CONTRIBUTING|SECURITY|LICENSE|CODE_OF_CONDUCT)\.md$'
LINKS='docs/(decisions|components|threat-model|release-checklist|identity-map)\.md|docs/(specs|superpowers|qa|measurements)/'
SELF='^(scripts/check-dev-notes\.sh|tests/test_dev_notes\.py|scripts/export-public\.sh|tests/test_export_public\.py)$'
status=0
tracked=$(git ls-files | grep -E "$NOTES" | grep -vE "$USER_DOCS" || true)
if [ -n "$tracked" ]; then
  echo "check-dev-notes: development notes are tracked; move them to the notes repository and untrack them:" >&2
  echo "$tracked" >&2
  status=1
fi
linking=$(git ls-files | grep -vE "$SELF" | while IFS= read -r f; do
  [ -f "$f" ] && grep -IlE "$LINKS" -- "$f" 2>/dev/null || true
done)
if [ -n "$linking" ]; then
  echo "check-dev-notes: these files link to development notes that are not in the repository:" >&2
  echo "$linking" >&2
  status=1
fi
exit $status
