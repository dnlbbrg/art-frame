"""Where the checks find the script's work dir (mounted at /work by scripts/upgrade-check.sh)."""

from __future__ import annotations

from pathlib import Path

WORK = Path("/work")
STORE_DIR = WORK / "config" / ".storage"
STATE = WORK / "state.json"
