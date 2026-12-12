"""Budget constants and pure load estimates of the request limiter."""

from __future__ import annotations

from datetime import timedelta
import math
from typing import Any

from ..models import Rotation

ACCOUNT_DAILY_LIMIT = 10000
HISTORY_DAYS = 7
WARNING_PERCENT = 85
NOTIFY_INTERVAL = timedelta(seconds=1)
RATE_WINDOW = timedelta(hours=1)
COUNTED_KINDS = ("status", "command", "confirm")

ACTIVE_WINDOW = timedelta(minutes=10)
INTERVAL_ACTIVE = timedelta(minutes=5)
INTERVAL_CALM = timedelta(minutes=15)
INTERVAL_TIGHT = timedelta(minutes=30)
TIGHT_FRACTION = 0.7
HEAVY_FRACTION = 0.8
# A 401 counts as the account limit only for a token that worked this recently.
TRUSTED_FOR = timedelta(hours=24)
# The account limit resets at local midnight; a 401 that outlives it plus this buffer is real.
BLOCK_BUFFER = timedelta(minutes=30)
# Local waits after the 1st and 2nd refusal without Retry-After; the 3rd waits for midnight.
REFUSAL_STEPS = (timedelta(minutes=15), timedelta(hours=1))
# One rotation step: a status read, the upload, the confirmation polls and the delete of
# the image it replaces.
CALLS_PER_ROTATION = 1 + 1 + 8 + 1
# One step on the frame's own pictures: the next command and one status poll.
CALLS_PER_STEP = 1 + 1
SAVE_DELAY = 10
# Idle status polls of one frame a day at the calm interval.
IDLE_POLLS_PER_FRAME = 24 * 60 // int(INTERVAL_CALM.total_seconds() // 60)
# The private app API has no published limit; stay far below anything that looks abusive.
APP_DAILY_SOFT_CAP = 1000
# After the app API answers 429 or 5xx, leave it alone for this long.
APP_BLOCK = timedelta(minutes=15)


def _window_minutes(window: dict[str, Any]) -> int:
    """Return the minutes one window spans (it may wrap midnight)."""
    start_h, start_m = window["start"].split(":")
    end_h, end_m = window["end"].split(":")
    start = int(start_h) * 60 + int(start_m)
    end = int(end_h) * 60 + int(end_m)
    return (end - start) % (24 * 60)


def allowed_minutes_per_day(windows: list[dict[str, Any]]) -> float:
    """Return the average minutes a day the windows allow (1440 without windows); no sleep."""
    if not windows:
        return float(24 * 60)
    week = sum(len(set(w["days"])) * _window_minutes(w) for w in windows)
    return min(week / 7, float(24 * 60))


def calls_per_change(rotation: Rotation) -> int:
    """Return the requests one change costs: 2 for the frame source, else 11."""
    return CALLS_PER_STEP if rotation.source == "frame" else CALLS_PER_ROTATION


def changes_upper_bound(rotation: Rotation) -> int:
    """Return the changes a day the interval and the windows allow, sleep and dwell ignored."""
    interval = max(rotation.interval_minutes, 1)
    if not rotation.windows:
        return 24 * 60 // interval
    openings = sum(len(w["days"]) for w in rotation.windows) / 7
    return math.ceil(allowed_minutes_per_day(rotation.windows) / interval + openings)
