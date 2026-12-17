#!/usr/bin/env bash
# Prints the CHANGELOG section of one version as GitHub release notes and lints them for the Home Assistant update
# dialog with scripts/release-notes-lint.mjs (vendored, keep it byte-identical to its source).
#
#   scripts/release-notes.sh 0.1.2              print the notes, exit 1 when the lint fails
#   scripts/release-notes.sh 0.1.2 --publish    also create the release v0.1.2 (title = tag) on the public repo
#   scripts/release-notes.sh 0.1.2 --edit       rewrite the body and title of an existing release
#
# Rules of the notes: one line per bullet, at most 160 characters, at most 10 bullets, ### sections only.
set -euo pipefail
cd "$(dirname "$0")/.."
version="${1:?version, e.g. 0.1.2}"
mode="${2:-}"
repo="${ART_FRAME_PUBLIC_REPO:-dnlbbrg/art-frame-studio}"
notes="$(mktemp)"
trap 'rm -f "$notes"' EXIT
awk -v h="## [$version]" 'index($0,h)==1{f=1;next} /^## \[/{f=0} f' CHANGELOG.md | sed -e '/./,$!d' >"$notes"
[ -s "$notes" ] || { echo "release-notes: no CHANGELOG section for $version" >&2; exit 1; }
node scripts/release-notes-lint.mjs "$notes" --tag "v$version" --title "v$version"
case "$mode" in
  "") cat "$notes" ;;
  --publish) gh release create "v$version" -R "$repo" --target main --title "v$version" --notes-file "$notes" ;;
  --edit) gh release edit "v$version" -R "$repo" --title "v$version" --notes-file "$notes" ;;
  *) echo "release-notes: unknown option $mode" >&2; exit 2 ;;
esac
