"""A change that waits in a frame's queue is undone when nothing drives it any more."""

from __future__ import annotations

from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.const import PRIORITY_MANUAL

from .test_scheduler import (
    QueuedQueue,
    _make,
    _night,
    _rotation,
    _unload_schedulers,  # noqa: F401
)
from .test_scheduler_restart import _restart
from .test_scheduler_sleep import _tick_at


@pytest.mark.parametrize("how", ["switched off", "deleted", "moved to another frame"])
async def test_a_queued_change_of_a_slideshow_that_stops_is_cancelled(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, how: str
) -> None:
    scheduler, queues = await _make(hass, freezer, devices=("F1", "F2"), queued=True)
    await scheduler.upsert(_rotation())
    await scheduler.tick()
    queue = queues["F1"]
    assert isinstance(queue, QueuedQueue)
    assert [d.phase.value for d in queue.deliveries] == ["queued"]
    if how == "switched off":
        await scheduler.set_enabled("r1", False)
    elif how == "deleted":
        await scheduler.delete("r1")
    else:
        await scheduler.upsert(_rotation(target_id="F2"))
    assert queue.cancelled == [("d0", "not_active")]
    # Its dwell is given back (and a deleted slideshow keeps no run state at all).
    assert "r1:F1" not in scheduler._last_run
    assert scheduler._pending.get("r1:F1") is None


async def test_a_queued_change_stays_while_its_slideshow_goes_on(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation())
    await scheduler.tick()
    await scheduler.upsert(_rotation(interval_minutes=30))
    assert isinstance(queues["F1"], QueuedQueue)
    assert queues["F1"].cancelled == []


async def test_a_queued_change_is_cancelled_when_a_picture_is_sent_by_hand(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation())
    await scheduler.tick()
    freezer.tick(timedelta(minutes=1))
    queues["F1"].add_history("panel", PRIORITY_MANUAL)
    await scheduler.tick()
    assert isinstance(queues["F1"], QueuedQueue)
    assert queues["F1"].cancelled == [("d0", "superseded")]
    assert scheduler.paused_until("F1") is not None


async def test_a_restart_keeps_the_queued_change_undoable_when_the_frame_falls_asleep(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 21:55:00")
    scheduler = await _restart(hass, scheduler, queues)
    assert set(scheduler._pending) == {"r1:F1"}
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    assert isinstance(queues["F1"], QueuedQueue)
    assert queues["F1"].cancelled == [("d0", "asleep")]
    # The dwell is given back too: the change is due the moment the frame wakes.
    assert "r1:F1" not in scheduler._last_run


async def test_a_restart_drops_the_queued_change_of_a_slideshow_that_is_gone(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation())
    await scheduler.tick()
    assert set(scheduler._pending) == {"r1:F1"}
    scheduler._rotations.clear()
    await scheduler._save()
    scheduler = await _restart(hass, scheduler, queues)
    assert scheduler._pending == {}
