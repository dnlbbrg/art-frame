"""A rotation as the panel receives it: the stored fields plus where its rules put it in time."""

from __future__ import annotations

from datetime import datetime, time, timedelta
from typing import TYPE_CHECKING, Any
from zoneinfo import ZoneInfo

from .models_schedule import Rotation
from .time_rules_zone import ended, next_start, resolve, spans

if TYPE_CHECKING:
    from .scheduler import RotationScheduler

SPAN_DAYS = 35  # how many local days of spans the panel gets


def rotation_wire(rotation: Rotation, now: datetime, zone: ZoneInfo) -> dict[str, Any]:
    """Return the rotation with `spans`, `spans_from`, `next_start` and `ended` (5.4).

    The spans cover the 35 local days from today 00:00 as UTC instants, so the panel never
    computes an occurrence. A rotation without rules ("Immer"), a disabled one and a static one
    have none; `next_start` is the next rule start (None when there is none) and `ended` is True
    once every rule is over, unless the rotation runs on with its own source outside its rules
    (`outside` "source"). Unknown keys are ignored by `Rotation.from_dict`, so a panel that sends
    them back changes nothing.
    """
    today = now.astimezone(zone).date()
    live = rotation.runs
    first = resolve(datetime.combine(today, time.min), zone, "start")
    last = resolve(datetime.combine(today + timedelta(days=SPAN_DAYS), time.min), zone, "start")
    upcoming = next_start(rotation.rules, now, zone) if live else None
    return {
        **rotation.to_dict(),
        "spans": [
            {
                "start": span.start.isoformat(),
                "end": span.end.isoformat(),
                "rule_id": span.rule_id,
                "album_id": span.album_id,
            }
            for span in (spans(rotation.rules, first, last, zone) if live else [])
        ],
        "spans_from": today.isoformat(),
        "next_start": upcoming.isoformat() if upcoming else None,
        "ended": live and rotation.outside != "source" and ended(rotation.rules, now, zone),
    }


def rotation_status(scheduler: RotationScheduler) -> dict[str, Any]:
    """Return how the conditions of every rotation stand, by rotation id (empty without engine)."""
    engine = scheduler.conditions
    if engine is None:
        return {}
    return {r.id: engine.status(r).to_dict() for r in scheduler.rotations()}
