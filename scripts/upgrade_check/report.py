"""The verdicts of a check run: one line "ok:" or "FAIL:" per claim, and the exit code."""

from __future__ import annotations

import sys

failures: list[str] = []


def ok(message: str) -> None:
    """Print one claim that held."""
    print(f"ok: {message}", flush=True)


def check(condition: bool, message: str) -> None:
    """Print ok or FAIL for one claim; the exit code of the run says whether any failed."""
    if condition:
        ok(message)
    else:
        print(f"FAIL: {message}", flush=True)
        failures.append(message)


def finish() -> None:
    """Exit 0 when every claim held, 1 when any failed."""
    sys.exit(1 if failures else 0)
