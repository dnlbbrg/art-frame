"""Forecast counting of the rotation scheduler: changes per day under windows, sleep and dwell."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util

from .models import Rotation
from .scheduler_windows import LOOKAHEAD, window_source

if TYPE_CHECKING:
    from .sleep import SleepManager


class PlanningMixin:
    """Counting methods of RotationScheduler; they read the scheduler's rotations and sleep."""

    _rotations: dict[str, Rotation]
    _sleep: SleepManager
    _rot_version: int
    _plan_cache: dict[tuple[Any, ...], int]
    _dead_cache: dict[tuple[str, str, int, int], bool]
    _allowed_cache: dict[tuple[Any, ...], list[int]]

    if TYPE_CHECKING:

        def _dwell(self, rotation: Rotation, device_id: str) -> timedelta: ...

        def _targets(self, rotation: Rotation) -> list[str]: ...

    def changes_per_day(
        self, rotation: Rotation, device_id: str, interval_minutes: int | None = None
    ) -> float:
        """Estimate the changes a day a rotation would make on a frame at an interval.

        Over the next 7 local days: the minutes the windows allow and no sleep plan covers form
        runs, and each run changes once at its start and then once per dwell (the battery
        dwell included). The runs are cached, so every preset costs one scan.
        """
        draft = replace(rotation, interval_minutes=interval_minutes or rotation.interval_minutes)
        dwell = max(1, int(self._dwell(draft, device_id).total_seconds() // 60))
        today = dt_util.now().date()
        key = (repr(rotation.windows), device_id, self._sleep.version, today)
        runs = self._allowed_cache.get(key)
        if runs is None:
            runs = self._allowed_runs(rotation, device_id)
            if len(self._allowed_cache) > 64:
                self._allowed_cache.clear()
            self._allowed_cache[key] = runs
        return sum(1 + (length - 1) // dwell for length in runs) / 7

    def _allowed_runs(self, rotation: Rotation, device_id: str) -> list[int]:
        """Return the lengths in minutes of the uninterrupted allowed spans of the next 7 days."""
        midnight = dt_util.start_of_local_day()
        at = dt_util.as_utc(midnight)
        runs: list[int] = []
        length = 0
        for _ in range(7 * 24 * 60):
            local = dt_util.as_local(at)
            if window_source(rotation, local) is not None and not self._sleep.asleep(
                device_id, local, plans_only=True
            ):
                length += 1
            elif length:
                runs.append(length)
                length = 0
            at += timedelta(minutes=1)
        if length:
            runs.append(length)
        return runs

    def planned_per_day(self, device_id: str) -> float:
        """Return the image changes per day the active rotations really run for a frame.

        It is the rate after the low battery rule and the battery dwell, not the interval
        as set, windows and sleep included: a frame that sleeps every night is forecast at the
        rate it runs. The week average of planned_changes, so the frame card, the sensor and
        the sleep section read one number.
        """
        return self.planned_changes(device_id, dt_util.now(), 7) / 7

    def planned_changes(
        self, device_id: str, start: datetime, days: int = 7, *, ignore_sleep: bool = False
    ) -> int:
        """Count the changes the enabled rotations of a frame run in the next `days` days.

        The same minute scan as _next_run, with the dwell, the wake rule (one change per
        frame at wake) and sleep. Rotations a plan kills (never_runs) are left out, so the
        difference with `ignore_sleep` is a real saving. Pauses and only-when are ignored:
        this is the steady rate, not a prediction of one night.
        """
        rotations = sorted(
            (
                r
                for r in self._rotations.values()
                if r.runs and device_id in self._targets(r) and not self.never_runs(r, device_id)
            ),
            key=lambda r: r.id,
        )
        at = dt_util.as_utc(start).replace(second=0, microsecond=0)
        dwells = {r.id: self._dwell(r, device_id) for r in rotations}
        key = (
            device_id,
            days,
            ignore_sleep,
            at.replace(minute=0),
            self._sleep.version,
            self._rot_version,
            tuple(sorted(dwells.items())),
        )
        if key in self._plan_cache:
            return self._plan_cache[key]
        end = at + timedelta(days=days)
        due = dict.fromkeys(dwells, at)
        count = 0
        step = timedelta(minutes=1)
        while at < end and rotations:
            local = dt_util.as_local(at)
            ready = [r for r in rotations if due[r.id] <= at and window_source(r, local)]
            if not ready:
                # Nothing can send yet: jump to the first dwell that ends, else the next minute.
                at = max(at + step, min(due.values()))
                continue
            if not ignore_sleep and self._sleep.asleep(device_id, local):
                at += step
                continue
            wake = not ignore_sleep and self._sleep.asleep(device_id, dt_util.as_local(at - step))
            for index, rotation in enumerate(ready):
                if not (wake and index):
                    count += 1
                # At the wake minute the other rotations restart their dwell without sending.
                due[rotation.id] = at + dwells[rotation.id]
            at += step
        if len(self._plan_cache) > 256:
            self._plan_cache.clear()
        self._plan_cache[key] = count
        return count

    def never_runs(self, rotation: Rotation, device_id: str) -> bool:
        """Return True when the sleep plans cover every allowed minute of the next 8 days.

        Plans only: a hold ends, a plan repeats. A rotation without windows is allowed all day.
        """
        key = (rotation.id, device_id, self._sleep.version, self._rot_version)
        if key in self._dead_cache:
            return self._dead_cache[key]
        at = dt_util.as_utc(dt_util.now()).replace(second=0, microsecond=0)
        dead = True
        # shortcut: minute scan that stops at the first minute the rotation can run, upgrade
        # if profiling shows the dead case (a scan of the whole range) matters.
        for _ in range(int(LOOKAHEAD.total_seconds() // 60)):
            local = dt_util.as_local(at)
            if window_source(rotation, local) is not None and not self._sleep.asleep(
                device_id, local, plans_only=True
            ):
                dead = False
                break
            at += timedelta(minutes=1)
        if len(self._dead_cache) > 256:
            self._dead_cache.clear()
        self._dead_cache[key] = dead
        return dead
