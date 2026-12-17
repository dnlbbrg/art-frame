"""The log of a Home Assistant run: no error or traceback from the integration."""

from __future__ import annotations

import re

from ha_client import DOMAIN
from paths import WORK
from report import check, finish, ok

BLOCK_START = re.compile(r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d")


def scan_log(label: str, baseline: bool) -> None:
    """Show the integration's warnings and fail on its errors and tracebacks."""
    blocks: list[list[str]] = []
    for line in (WORK / "logs" / f"{label}.log").read_text(errors="replace").splitlines():
        if BLOCK_START.match(line) or not blocks:
            blocks.append([])
        blocks[-1].append(line)
    ours = [b for b in blocks if any(DOMAIN in line for line in b)]
    errors = [
        b
        for b in ours
        if re.search(r" (ERROR|CRITICAL) ", b[0]) or any("Traceback" in x for x in b)
    ]
    warnings = [b for b in ours if re.search(r" WARNING ", b[0])]
    infos = [b[0] for b in ours if " INFO " in b[0]]
    for block in warnings:
        print(f"    note: {block[0][:200]}")
    for line in infos:
        print(f"    info: {line[:200]}")
    for block in errors:
        print("\n".join(f"    | {line[:200]}" for line in block[:12]))
    if baseline:
        ok(f"log of {label}: {len(errors)} errors, {len(warnings)} warnings (shown, not judged)")
        return
    check(
        not errors,
        f"log of {label}: no error or traceback from {DOMAIN} ({len(warnings)} warnings shown)",
    )
    finish()
