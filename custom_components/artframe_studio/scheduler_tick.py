"""The minute tick of the rotation scheduler and the push when the local day turns."""

from __future__ import annotations

import asyncio
from datetime import date, datetime
from typing import TYPE_CHECKING

from .local_zone import local_zone


class TickMixin:
    """Entry of the minute tick of RotationScheduler; it reads the tick in progress."""

    _tick_task: asyncio.Task[None] | None
    # The zone and local date of the last tick that ran.
    _last_day: tuple[str, date] | None = None

    if TYPE_CHECKING:

        async def tick(self, now: datetime | None = None) -> None:
            """Submit the next image to every frame whose rotation is due."""

        def _changed(self) -> None: ...

    async def _on_tick(self, now: datetime) -> None:
        """Run the minute tick unless the one before is still busy (it would run beside it)."""
        if self._tick_task is not None and not self._tick_task.done():
            return
        self._push_new_day(now)
        self._tick_task = asyncio.ensure_future(self.tick(now))
        await self._tick_task

    def _push_new_day(self, now: datetime) -> None:
        """Tell the listeners once when the local date or Home Assistant's zone changed.

        The panel's spans start at today 00:00 in the zone, so they are sent again for the new day
        and for a new zone, which is read on every tick (5.4).
        """
        zone = local_zone()
        day = (zone.key, now.astimezone(zone).date())
        last, self._last_day = self._last_day, day
        if last is not None and last != day:
            self._changed()
