"""Tests for editing a slideshow while one of its time rules is running."""

from __future__ import annotations

from dataclasses import replace
from datetime import date
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.scheduler import RotationScheduler

from .test_scheduler import QueuedQueue, _make, _rotation, _unload_schedulers  # noqa: F401

# Friday 16:00 to Sunday 18:00, every week; the Saturday of 19 December lies inside the one that
# started on Friday 18 December.
WEEKEND = TimeRule(
    id="w",
    start_date="2026-12-11",
    weekdays=[4],
    start="16:00",
    end="18:00",
    end_day=2,
)
SATURDAY = "2026-12-19 10:00:00+00:00"


async def _running(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> tuple[RotationScheduler, QueuedQueue, Rotation]:
    """Return a scheduler whose weekend slideshow has a change queued on Saturday 10:00."""
    scheduler, queues = await _make(hass, freezer, queued=True)
    rotation = _rotation(interval_minutes=60, rules=[WEEKEND])
    freezer.move_to(SATURDAY)
    await scheduler.upsert(rotation)
    await hass.async_block_till_done()
    queue = queues["F1"]
    assert isinstance(queue, QueuedQueue)
    assert len(queue.submitted) == 1
    return scheduler, queue, rotation


async def test_skipping_the_running_occurrence_ends_it_at_once_and_gives_the_dwell_back(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queue, rotation = await _running(hass, freezer)
    await scheduler.upsert(replace(rotation, rules=[replace(WEEKEND, skip=["2026-12-18"])]))
    await hass.async_block_till_done()
    # No minute tick ran: the save itself ended the weekend and took back its queued change.
    assert queue.cancelled == [("d0", "not_active")]
    assert "r1:F1" not in scheduler._last_run
    assert scheduler.sleep.skipped("F1", 7, date(2026, 12, 19)) == 0


@pytest.mark.parametrize(
    "change", [{"start_date": "2026-12-25"}, {"end_date": "2026-12-17"}], ids=["start", "end"]
)
async def test_moving_the_start_date_or_end_date_past_the_running_occurrence_ends_it(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, change: dict[str, Any]
) -> None:
    scheduler, queue, rotation = await _running(hass, freezer)
    await scheduler.upsert(replace(rotation, rules=[replace(WEEKEND, **change)]))
    await hass.async_block_till_done()
    assert queue.cancelled == [("d0", "not_active")]


async def test_editing_times_inside_the_running_occurrence_keeps_it_running(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queue, rotation = await _running(hass, freezer)
    await scheduler.upsert(replace(rotation, rules=[replace(WEEKEND, start="15:00", end="20:00")]))
    await hass.async_block_till_done()
    assert queue.cancelled == []
    assert scheduler._last_run["r1:F1"] is not None
    assert len(queue.submitted) == 1
