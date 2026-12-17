"""Tests for a Home Assistant restart while the rotation scheduler has a sleep in progress."""

from __future__ import annotations

import random
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from pytest_homeassistant.common import async_capture_events

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.const import EVENT_SLEEP_ENDED, EVENT_SLEEP_STARTED
from custom_components.artframe_studio.scheduler import RotationScheduler

from .test_scheduler import (
    FakeLibrary,
    FakePlaces,
    _created,
    _make,
    _night,
    _rotation,
    _unload_schedulers,  # noqa: F401
)
from .test_scheduler_sleep import _tick_at


async def _restart(
    hass: HomeAssistant, scheduler: RotationScheduler, queues: dict[str, Any]
) -> RotationScheduler:
    """Reload the scheduler from the same store, as a Home Assistant restart does."""
    scheduler.unload()
    again = RotationScheduler(
        hass,
        Store(hass, 1, "artframe_studio.rotations_test"),
        queues,
        FakeLibrary({"A": ["i1", "i2", "i3"]}),
        RequestLimiter(hass, 5000),
        FakePlaces(),  # type: ignore[arg-type]
        sleep=scheduler.sleep,
        rng=random.Random(1),
    )
    await again.load()
    _created.append(again)
    return again


async def test_restart_during_sleep_neither_announces_it_again_nor_loses_the_count(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    started = async_capture_events(hass, EVENT_SLEEP_STARTED)
    ended = async_capture_events(hass, EVENT_SLEEP_ENDED)
    await scheduler.tick()
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    freezer.move_to("2026-12-15 06:00:00+00:00")
    scheduler = await _restart(hass, scheduler, queues)
    await scheduler.tick()
    await _tick_at(scheduler, freezer, "2026-12-15 07:00:00")
    await hass.async_block_till_done()
    assert len(started) == 1
    assert [e.data["slept_from"] for e in ended] == ["2026-12-14T22:00:00+00:00"]
    # The slots 22:00 to 07:00 are ten, the wake change takes one.
    assert ended[0].data["skipped"] == 9


async def test_restart_across_the_wake_ends_the_sleep_at_the_planned_wake(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    ended = async_capture_events(hass, EVENT_SLEEP_ENDED)
    await scheduler.tick()
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    # Home Assistant is down from 23:00 to 09:00 and wakes up after the planned 07:00.
    freezer.move_to("2026-12-15 09:00:00+00:00")
    scheduler = await _restart(hass, scheduler, queues)
    await scheduler.tick()
    await hass.async_block_till_done()
    assert [e.data["slept_from"] for e in ended] == ["2026-12-14T22:00:00+00:00"]
    # The awake hours 08:00 and 09:00 are no skipped changes: ten slots, the wake change takes one.
    assert ended[0].data["skipped"] == 9
    assert len(queues["F1"].submitted) == 2
