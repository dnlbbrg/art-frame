"""Tests for the minute tick of the rotation scheduler."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .test_scheduler import (
    FakeLibrary,
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)


class GatedLibrary(FakeLibrary):
    """A library whose first picture lookup waits for the test, like a slow cloud call."""

    def __init__(self, albums: dict[str, list[str]]) -> None:
        super().__init__(albums)
        self.gate = asyncio.Event()
        self.waiting = asyncio.Event()

    async def get(self, image_id: str) -> Any:
        self.waiting.set()
        await self.gate.wait()
        return await super().get(image_id)


async def _settle() -> None:
    """Let every task that can make progress without outside help run."""
    for _ in range(10):
        await asyncio.sleep(0)


async def test_a_tick_that_outlasts_a_minute_starts_no_second_tick(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = GatedLibrary({"A": ["i1", "i2", "i3"]})
    scheduler, queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(_rotation())
    first = asyncio.ensure_future(scheduler._on_tick(dt_util.now()))
    await library.waiting.wait()
    freezer.tick(timedelta(minutes=1))
    # The next minute's tick finds the first one busy and leaves it alone.
    second = asyncio.ensure_future(scheduler._on_tick(dt_util.now()))
    await _settle()
    finished = second.done()
    library.gate.set()
    await asyncio.gather(first, second)
    assert finished
    assert len(queues["F1"].submitted) == 1
    # Once it has ended the next tick runs again.
    freezer.tick(timedelta(minutes=15))
    await scheduler._on_tick(dt_util.now())
    assert len(queues["F1"].submitted) == 2


async def test_unload_during_a_tick_ends_it_before_anything_is_sent(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = GatedLibrary({"A": ["i1", "i2", "i3"]})
    scheduler, queues = await _make(hass, freezer, devices=("F1", "F2"), library=library)
    await scheduler.upsert(_rotation(id="r1", target_id="F1"))
    await scheduler.upsert(_rotation(id="r2", target_id="F2"))
    running = asyncio.ensure_future(scheduler._on_tick(dt_util.now()))
    await library.waiting.wait()
    unloading = asyncio.ensure_future(scheduler.async_unload())
    await _settle()
    ended = unloading.done()
    library.gate.set()
    await asyncio.gather(running, unloading, return_exceptions=True)
    await hass.async_block_till_done()
    assert ended
    assert queues["F1"].submitted == []
    assert queues["F2"].submitted == []
