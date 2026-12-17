"""The background work of one frame sync: tracked, so an unload can end it before the next setup."""

from __future__ import annotations

import asyncio
from collections.abc import Coroutine
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant


class SyncTasks:
    """Own the tasks a sync starts; once stopped, nothing new starts."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Create an empty, running set."""
        self._hass = hass
        self._tasks: set[asyncio.Task[Any]] = set()
        self._writes: set[asyncio.Task[Any]] = set()
        self.stopped = False

    def spawn(self, work: Coroutine[Any, Any, Any], name: str) -> None:
        """Run the work in the background; drop it when the sync is already stopped."""
        if self.stopped:
            work.close()
            return
        task = self._hass.async_create_background_task(work, name)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def write[T](self, work: Coroutine[Any, Any, T], name: str) -> T:
        """Await a library write that a cancel must not cut off: ``stop`` waits for it.

        The write runs in an executor thread that a cancelled task cannot stop, so the half
        written picture would land under the old library after the next setup began.
        """
        task = self._hass.async_create_background_task(work, name)
        self._writes.add(task)
        task.add_done_callback(self._writes.discard)
        return await asyncio.shield(task)

    async def stop(self) -> None:
        """Cancel everything waiting or downloading, then wait for the writes already begun."""
        self.stopped = True
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await asyncio.gather(*self._writes, return_exceptions=True)
