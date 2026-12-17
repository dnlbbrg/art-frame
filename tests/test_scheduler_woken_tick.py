"""Tests for the tick a save or a changed condition asks for, beside the minute tick."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant

from custom_components.artframe_studio.models import Album

from .rule_support import entity_condition, times, window
from .test_scheduler import (
    ALL_DAYS,
    FakeLibrary,
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)

GUEST = "input_boolean.guest"


async def test_rotation_changes_at_once_when_conditions_start_holding_after_dwell(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "on")
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    await hass.async_block_till_done()
    assert len(queues["F1"].submitted) == 1
    hass.states.async_set(GUEST, "off")
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=20))
    # No minute tick runs: the entity turning on is what changes the picture, at once.
    hass.states.async_set(GUEST, "on")
    await hass.async_block_till_done()
    assert len(queues["F1"].submitted) == 2


async def test_rotation_waits_for_dwell_when_conditions_flap(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "on")
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    await hass.async_block_till_done()
    assert len(queues["F1"].submitted) == 1
    for state in ("off", "on", "off", "on"):
        freezer.tick(timedelta(minutes=1))
        hass.states.async_set(GUEST, state)
        await hass.async_block_till_done()
    # Four flaps in four minutes never beat the 15 minute dwell.
    assert len(queues["F1"].submitted) == 1
    freezer.tick(timedelta(minutes=11))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 2


async def test_saving_inside_a_rule_changes_at_once(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    # Monday 12:00 lies inside the rule; nothing ticks, the save itself asks for a tick.
    await scheduler.upsert(_rotation(**times(window(ALL_DAYS, "08:00", "18:00"))))
    await hass.async_block_till_done()
    assert len(queues["F1"].submitted) == 1


async def test_overlapping_woken_and_minute_tick_send_once(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "off")
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    await hass.async_block_till_done()
    hass.states.async_set(GUEST, "on")  # the woken tick is queued by this
    await asyncio.gather(scheduler.tick(), scheduler.tick(), hass.async_block_till_done())
    assert len(queues["F1"].submitted) == 1


class SlowLibrary(FakeLibrary):
    """A library that yields to the event loop, so two ticks can interleave."""

    during_pick: Callable[[], None] | None = None

    async def albums(self) -> list[Album]:
        if (hook := self.during_pick) is not None:
            self.during_pick = None
            hook()
        await asyncio.sleep(0)
        return await super().albums()


async def test_overlapping_woken_and_minute_tick_send_once_even_when_picking_yields(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, library=SlowLibrary({"A": ["i1", "i2"]}))
    await scheduler.upsert(_rotation())
    await asyncio.gather(scheduler.tick(), scheduler.tick(), scheduler.tick())
    assert len(queues["F1"].submitted) == 1


async def test_a_wake_during_a_woken_tick_runs_one_more_tick(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = SlowLibrary({"A": ["i1", "i2"]})
    scheduler, queues = await _make(hass, freezer, devices=("F1", "F2"), library=library)
    for rotation_id, device, entity in (("a2", "F2", "input_boolean.two"), ("b1", "F1", GUEST)):
        hass.states.async_set(entity, "off")
        conditions = entity_condition(entity)
        await scheduler.upsert(_rotation(id=rotation_id, target_id=device, conditions=conditions))
    await hass.async_block_till_done()
    # "a2" is passed over as not holding; while "b1" picks its image, its entity turns on.
    library.during_pick = lambda: hass.states.async_set("input_boolean.two", "on")
    hass.states.async_set(GUEST, "on")
    await hass.async_block_till_done()
    assert (len(queues["F1"].submitted), len(queues["F2"].submitted)) == (1, 1)
