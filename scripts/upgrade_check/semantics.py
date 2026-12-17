"""What 0.1.7 did with a slideshow's windows, written down again to hold the new rules against it.

The functions follow the released code (window_source and _in_span of its scheduler), not the
code under test: a slideshow with windows ran when one of them covered the local time, and a
window over midnight began on the day before once the clock passed midnight.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from report import check

STEP = timedelta(minutes=15)
DAYS = 8


def _minutes(clock: str) -> int:
    hours, minutes = clock.split(":")
    return int(hours) * 60 + int(minutes)


def old_album(windows: list[dict[str, Any]], now: datetime) -> str | None:
    """Return the narrowed album ("" for the whole source) of the window active, None if none is."""
    current = now.hour * 60 + now.minute
    for window in windows:
        start, end = _minutes(window["start"]), _minutes(window["end"])
        inside = start <= current < end if start <= end else current >= start or current < end
        if not inside:
            continue
        began = (now.weekday() - 1) % 7 if start > end and current < end else now.weekday()
        if began in window["days"]:
            return str(window.get("album_id") or "")
    return None


def expected_rules(old: dict[str, Any]) -> list[tuple[Any, ...]]:
    """Return the rules a slideshow's windows must have become: weekly, the same days and times."""
    own = old.get("album_ids") or []
    rules = []
    for window in old["windows"]:
        start, end = (_padded(window[key]) for key in ("start", "end"))
        album = str(window.get("album_id") or "")
        narrowed = "" if old.get("source", "albums") != "albums" or album in own else album
        rules.append(
            ("weekly", sorted(window["days"]), start, end, 1 if end < start else 0, narrowed)
        )
    return rules


def _padded(clock: str) -> str:
    hours, minutes = clock.split(":")
    return f"{int(hours):02d}:{int(minutes):02d}"


def actual_rules(new: dict[str, Any]) -> list[tuple[Any, ...]]:
    """Return the rules of a slideshow of the new version in the shape of expected_rules."""
    return [
        (r["repeat"], r["weekdays"], r["start"], r["end"], r["end_day"], r["album_id"])
        for r in new.get("rules", [])
    ]


def check_windows_became_rules(
    sent: list[dict[str, Any]], boot: dict[str, Any], zone: str, now: datetime
) -> None:
    """Check each slideshow's rules, its condition and the times it is on, against 0.1.7's."""
    tz = ZoneInfo(zone)
    wire = {r["id"]: r for r in boot["rotations"]}
    for old in sent:
        new = wire[old["id"]]
        name = old["id"]
        check(
            actual_rules(new) == expected_rules(old),
            f"{name}: its windows are weekly rules with the same days and times "
            f"({actual_rules(new)})",
        )
        entity = old.get("only_when")
        found = [(c["kind"], c["entity_id"], c["state"]) for c in new.get("conditions", [])]
        check(
            found == ([("entity", entity, "on")] if entity else []),
            f"{name}: its entity condition is kept ({found})",
        )
        if not (old["enabled"] and old["mode"] == "rotate"):
            check(not new["spans"], f"{name}: it is not running, so no time is planned")
            continue
        if not old["windows"]:
            continue  # always on: no rule, so no planned span either
        spans = [
            (datetime.fromisoformat(s["start"]), datetime.fromisoformat(s["end"]), s["album_id"])
            for s in new["spans"]
        ]
        wrong = []
        moment = now.astimezone(tz).replace(minute=0, second=0, microsecond=0)
        for _ in range(int(timedelta(days=DAYS) / STEP)):
            moment += STEP
            album = old_album(old["windows"], moment)
            hit = [s for s in spans if s[0] <= moment < s[1]]
            if (album is not None) != bool(hit) or (hit and hit[0][2] != album):
                wrong.append(moment.strftime("%a %H:%M"))
        check(
            not wrong,
            f"{name}: over {DAYS} days it is on exactly when 0.1.7 had it on (differs at "
            f"{wrong[:4]})",
        )
