"""What the fake SwitchBot cloud was asked."""

from __future__ import annotations

import json
import re

from paths import WORK
from report import check, finish


def cloud() -> None:
    """Check that the integration talked to the fake cloud, and only as it signs and knows."""
    lines = [json.loads(x) for x in (WORK / "net" / "requests.jsonl").read_text().splitlines()]
    verdicts = sorted({x["v"] for x in lines})
    check(bool(lines), f"the fake cloud answered {len(lines)} requests")
    check(verdicts == ["ok"], f"every request was signed and known ({verdicts})")
    seen = sorted({re.sub(r"AA\d+", "<id>", f"{x['m']} {x['p']}") for x in lines})
    print("    endpoints:", "; ".join(seen))
    finish()
