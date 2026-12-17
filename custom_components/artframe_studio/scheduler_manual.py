"""What a manual send does to the rotation scheduler: the pause it puts on a frame."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util

from .delivery_restore import SOURCE_TURN
from .local_zone import local_zone
from .models_schedule import Rotation
from .scheduler_windows import NOT_ON_FRAME, SOURCE, DeliveryQueueLike
from .time_rules_zone import is_active, next_start

if TYPE_CHECKING:
    from .sleep import SleepManager


class ManualMixin:
    """Pause and takeover methods of RotationScheduler; they read and write its pause state."""

    _rotations: dict[str, Rotation]
    _sleep: SleepManager
    _paused: dict[str, datetime | None]
    _seen_manual: dict[str, datetime]
    _started: datetime

    if TYPE_CHECKING:

        async def _save(self) -> None: ...

        def _dwell(self, rotation: Rotation, device_id: str) -> timedelta: ...

        def _targets(self, rotation: Rotation) -> list[str]: ...

        async def _cancel_frame_pending(self, device_id: str) -> None: ...

    async def pause_frame(self, device_id: str, until: datetime | None) -> None:
        """Pause rotations on a frame until `until`, or until resume_frame when None."""
        self._paused[device_id] = until
        await self._save()

    async def resume_frame(self, device_id: str) -> None:
        """End a pause."""
        if self._paused.pop(device_id, False) is not False:
            await self._save()

    def paused_until(self, device_id: str, now: datetime | None = None) -> datetime | None:
        """Return when a running pause of a frame ends, None when it is not paused."""
        until = self._paused.get(device_id)
        if until is None or dt_util.as_utc(until) <= dt_util.as_utc(now or dt_util.now()):
            return None
        return until

    async def manual_takeover(self, device_id: str, now: datetime | None = None) -> None:
        """Pause a frame after a manual send; the pause always ends by itself.

        A rotation that is running (no rules, a rule active, or its own source between the rules)
        resumes when its interval after the manual picture is over: an occurrence may last a week,
        so pausing it to the next start would freeze a whole visit. A rotation outside every rule
        resumes when the next rule starts (never, once every rule has ended). The next wake of a
        sleeping frame counts as before. A frame no rotation drives is not paused.
        """
        now = dt_util.as_local(now or dt_util.now())
        zone = local_zone()
        # What a rotation still has waiting in the queue would land behind the person's picture.
        await self._cancel_frame_pending(device_id)
        wake = self._sleep.next_wake(device_id, now)
        starts: list[datetime] = []
        for r in self._rotations.values():
            if not r.runs or device_id not in self._targets(r):
                continue
            if (
                r.rules
                and r.outside == "hold"
                and not any(is_active(x, now, zone) for x in r.rules)
            ):
                if (nxt := next_start(r.rules, now, zone)) is not None:
                    starts.append(nxt)
                if wake is not None:
                    starts.append(wake)
            else:
                # Real time, not wall clock: a dwell across a DST switch keeps its length.
                due = dt_util.as_local(dt_util.as_utc(now) + self._dwell(r, device_id))
                starts.append(max(due, wake) if wake is not None else due)
        if starts:
            await self.pause_frame(device_id, min(starts))

    @staticmethod
    def _newest_manual(queue: DeliveryQueueLike) -> datetime | None:
        """Return when the newest delivery the user made was created, None without.

        A schedule send and the resend after a turn pick no picture, so neither pauses a rotation,
        and a send that failed, was cancelled or expired put nothing on the frame.
        """
        return max(
            (
                d.created_at
                for d in [queue.current(), *queue.history()]
                if d and d.source not in (SOURCE, SOURCE_TURN) and d.phase not in NOT_ON_FRAME
            ),
            default=None,
        )

    async def _detect_manual(self, device_id: str, queue: DeliveryQueueLike) -> None:
        """Take over the frame when a non-schedule delivery appeared since we last looked.

        A frame no rotation drives is not paused by it (manual_takeover knows), but the send
        is still marked as seen.
        """
        sent = self._newest_manual(queue)
        if sent is not None and sent > self._seen_manual.get(device_id, self._started):
            self._seen_manual[device_id] = sent
            await self.manual_takeover(device_id, sent)
