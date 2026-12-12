"""Sleep window rules: validation and the weekly-window coverage test."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.exceptions import ServiceValidationError

from .scheduler_windows import _minutes


def validate_window(window: dict[str, Any]) -> None:
    """Raise ServiceValidationError for a malformed sleep window."""
    if not all(k in window for k in ("days", "start", "end")):
        raise ServiceValidationError("A window needs days, start and end")
    _minutes(window["start"])
    _minutes(window["end"])
    days = window["days"]
    if not days or any(d not in range(7) for d in days):
        raise ServiceValidationError("Window days must be 0 (Monday) to 6 (Sunday)")


def sleep_window_covers(window: dict[str, Any], local: datetime) -> bool:
    """Return True when the weekly window covers the local time.

    A window with start after end crosses midnight and belongs to the day it starts on. In
    sleep only, equal times mean 24 hours from the start (the rotation helper `_in_span`
    keeps reading them as never: changing it would start stored rotations sending).
    In the repeated hour of the autumn switch the second pass reads as its last minute, so
    nothing flips back and no second wake change happens.
    """
    start, end = _minutes(window["start"]), _minutes(window["end"])
    minute = local.hour * 60 + (59 if local.fold else local.minute)
    days = window["days"]
    if start < end:
        return local.weekday() in days and start <= minute < end
    if minute >= start and local.weekday() in days:
        return True
    return minute < end and (local.weekday() - 1) % 7 in days
