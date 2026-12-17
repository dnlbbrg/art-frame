# Contributing

1. Set up as in [MANUAL.md section 1](MANUAL.md#1-setup), including `git config core.hooksPath .githooks`.
2. Run the tests locally before every commit; the pre-commit hook runs `scripts/gate-fast.sh` (budgets, copy check,
   ruff, mypy, tsc, `npm test`, and pytest without the `exhaustive` cases). The pre-push hook runs the complete
   suite, `exhaustive` included (commands in `MANUAL.md` section 2). Mark a new full product or state machine
   `@pytest.mark.exhaustive` and split it into cases.
3. GitHub Actions run only the HACS and hassfest validation. There are no test jobs in Actions: tests run locally.
4. Code, comments, commits and docs in English. German UI copy uses real umlauts, no dash as punctuation, no comma
   next to "und".
5. Build every screen from `frontend/src/components` and the tokens in `frontend/src/styles/tokens.css`.
6. Rebuild and commit the panel bundle in its own commit (`MANUAL.md` section 3).
7. Never paste tokens, secrets, passwords, signed URLs or real device serials into issues, tests or fixtures.
