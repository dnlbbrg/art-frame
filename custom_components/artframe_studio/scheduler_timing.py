"""Timing of the rotation scheduler: when the next change of a frame comes."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util

from .local_zone import local_zone
from .models_schedule import Rotation
from .scheduler_windows import LOOKAHEAD, DeliveryQueueLike, window_source
from .time_rules_zone import next_start, spans

if TYPE_CHECKING:
    from .sleep import SleepManager


class TimingMixin:
    """Next-run methods of RotationScheduler; they read its rotations and run state."""

    _rotations: dict[str, Rotation]
    _sleep: SleepManager
    _last_run: dict[str, datetime]
    _paused: dict[str, datetime | None]
    _idle: set[str]
    _queues: dict[str, DeliveryQueueLike]

    if TYPE_CHECKING:

        def _condition_met(self, rotation: Rotation) -> bool: ...

        def _steppable(self, device_id: str) -> bool: ...

        def _dwell(self, rotation: Rotation, device_id: str) -> timedelta: ...

        def _targets(self, rotation: Rotation) -> list[str]: ...

    def next_runs(self) -> dict[str, datetime]:
        """Return the earliest next run per running rotation."""
        now = dt_util.as_local(dt_util.now())
        runs: dict[str, datetime] = {}
        for rotation in self._rotations.values():
            if not rotation.runs:
                continue
            times = [t for d in self._targets(rotation) if (t := self._next_run(rotation, d, now))]
            if times:
                runs[rotation.id] = min(times)
        return runs

    def next_run_for_frame(self, device_id: str) -> tuple[datetime, Rotation] | None:
        """Return the next image change a rotation plans for a frame, and that rotation."""
        now = dt_util.as_local(dt_util.now())
        best: tuple[datetime, Rotation] | None = None
        for rotation in self._rotations.values():
            if not rotation.runs or device_id not in self._targets(rotation):
                continue
            at = self._next_run(rotation, device_id, now)
            if at is not None and (best is None or at < best[0]):
                best = (at, rotation)
        return best

    def _allowed(self, rotation: Rotation, now: datetime) -> bool:
        return window_source(rotation, now) is not None

    def _next_run(self, rotation: Rotation, device_id: str, now: datetime) -> datetime | None:
        # Arithmetic and comparisons run in UTC: aware datetimes sharing one zone subtract and
        # compare by wall clock, which is off by an hour across a DST switch.
        # Nothing is planned while a condition holds the rotation, while the last pick
        # found no picture or while the frame cannot step; a delivery in flight is no reason.
        if (
            not self._condition_met(rotation)
            or f"{rotation.id}:{device_id}" in self._idle
            or (rotation.source == "frame" and not self._steppable(device_id))
        ):
            return None
        last = self._last_run.get(f"{rotation.id}:{device_id}")
        at = dt_util.as_utc(now)
        if last is not None:
            at = max(at, dt_util.as_utc(last) + self._dwell(rotation, device_id))
        if device_id in self._paused:
            until = self._paused[device_id]
            if until is None:
                return None
            at = max(at, dt_util.as_utc(until))
        # A temporary show holds the rotation until its picture is restored or replaced.
        if (queue := self._queues.get(device_id)) is not None and (shown := queue.temporary()):
            at = max(at, dt_util.as_utc(shown[0]))
        at = at.replace(second=0, microsecond=0)
        first = at
        # shortcut: minute scan, fine for a few rotations, upgrade if profiling shows it.
        for _ in range(int(LOOKAHEAD.total_seconds() // 60)):
            local = dt_util.as_local(at)
            if self._allowed(rotation, local) and not self._sleep.asleep(device_id, local):
                return local
            at += timedelta(minutes=1)
        # No rule time at all inside the lookahead (a rule every second week, a start date far
        # ahead): the next change is the next rule start, unless the frame is held without an end.
        zone = local_zone()
        reason = self._sleep.reason(device_id, dt_util.as_local(first))
        if (
            not spans(rotation.rules, first, first + LOOKAHEAD, zone)
            and (reason is None or reason.until is not None)
            and (start := next_start(rotation.rules, first, zone)) is not None
        ):
            return dt_util.as_local(max(start, first))
        return None
