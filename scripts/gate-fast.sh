#!/usr/bin/env bash
# Fast gate, the contract of .githooks/pre-commit: lint, format, types, copy, tests, budgets, private data, secrets.
# Runs locally on every commit, never in CI (by design). Optional scanners missing: a warning, not a failure.
# Usage: scripts/gate-fast.sh
set -euo pipefail
# Git exports GIT_DIR and friends into hooks; tests with their own temp repos would commit into this one.
unset $(git rev-parse --local-env-vars)
cd "$(git rev-parse --show-toplevel)"

PY=.venv/bin
[ -x "$PY/pytest" ] || { echo "gate-fast: .venv missing; run: python3.14 -m venv .venv && .venv/bin/pip install -r requirements_test.txt" >&2; exit 1; }
[ -d frontend/node_modules ] || { echo "gate-fast: frontend/node_modules missing; run: (cd frontend && npm ci)" >&2; exit 1; }

step() {
  local name="$1" start=$SECONDS
  shift
  if ! "$@"; then echo "gate-fast: FAILED $name" >&2; exit 1; fi
  echo "gate-fast: $name ok ($((SECONDS - start)) s)"
}
has_script() { node -e 'process.exit(require("./frontend/package.json").scripts?.[process.argv[1]] ? 0 : 1)' "$1"; }

step "ruff check" "$PY/ruff" check -q custom_components tests
step "ruff format" "$PY/ruff" format --check -q custom_components tests
step "mypy" "$PY/mypy" custom_components/artframe_studio
# German copy: no ae/oe/ue for umlauts, no dashes as punctuation, no comma next to "und", no English
step "check-copy" node frontend/scripts/check-copy.mjs
step "typecheck" npm --prefix frontend run --silent typecheck
step "frontend tests" npm --prefix frontend test --silent
if has_script lint; then step "lint" npm --prefix frontend run --silent lint; fi
if has_script format:check; then step "format" npm --prefix frontend run --silent format:check; fi
step "check-bundle" node frontend/scripts/check-bundle.mjs
step "check-size" node frontend/scripts/check-size.mjs
step "private-scan" node scripts/private-scan.mjs --staged
if command -v gitleaks >/dev/null; then
  step "gitleaks" gitleaks git --pre-commit --staged --redact --no-banner --log-level warn -c .gitleaks.toml .
else
  echo "gate-fast: WARNING gitleaks not installed (brew install gitleaks); staged secrets not scanned" >&2
fi
step "allowlist expiry" node scripts/check-allowlist-expiry.mjs
step "pytest" "$PY/pytest" -q -x -p no:cacheprovider
