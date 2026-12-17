"""Tests for what the rotation scheduler plans: the daily budget and the next change."""

from __future__ import annotations

from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util
import pytest

from .conditions_support import ONLY_WHEN
from .rule_support import entity_condition
from .test_scheduler import (
    FakeLibrary,
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)


async def test_a_share_cut_never_blocks_a_change_that_lowers_the_load(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer, devices=("F1", "F2"))
    await scheduler.upsert(_rotation(id="r1", target_id="F1"))
    await scheduler.upsert(_rotation(id="r2", target_id="F2", interval_minutes=30))
    # Both slideshows stay over the limit of the lowered share.
    scheduler.set_share(1000)
    with pytest.raises(ServiceValidationError, match="budget_exceeded"):
        await scheduler.upsert(_rotation(id="r2", target_id="F2", interval_minutes=15))
    # Slower, static and off lower the load: all of them work.
    await scheduler.upsert(_rotation(id="r2", target_id="F2", interval_minutes=60))
    await scheduler.upsert(_rotation(id="r2", target_id="F2", mode="static"))
    await scheduler.set_enabled("r1", False)
    assert not scheduler.rotation_for_frame("F1").enabled  # type: ignore[union-attr]
    # Raising the load again is refused: enabling and a faster interval.
    with pytest.raises(ServiceValidationError, match="budget_exceeded"):
        await scheduler.set_enabled("r1", True)
    with pytest.raises(ServiceValidationError, match="budget_exceeded"):
        await scheduler.upsert(_rotation(id="r2", target_id="F2", interval_minutes=15))


async def test_a_stored_rotation_outside_the_new_rules_can_be_switched_off_but_not_on(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    # A migration keeps an interval of 5 minutes as stored; seed it the way a load does.
    await scheduler.upsert(_rotation(interval_minutes=5), check_rules=False)
    await scheduler.set_enabled("r1", False)
    assert not scheduler.rotation_for_frame("F1").enabled  # type: ignore[union-attr]
    with pytest.raises(ServiceValidationError, match="interval_too_short"):
        await scheduler.set_enabled("r1", True)
    # An edit through the normal save is refused for the same reason.
    with pytest.raises(ServiceValidationError, match="interval_too_short"):
        await scheduler.upsert(_rotation(interval_minutes=5, enabled=False))


async def test_next_change_is_empty_while_the_only_when_entity_is_off(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    hass.states.async_set(ONLY_WHEN, "off")
    await scheduler.upsert(_rotation(conditions=entity_condition(ONLY_WHEN)))
    assert scheduler.next_run_for_frame("F1") is None
    assert scheduler.next_runs() == {}
    hass.states.async_set(ONLY_WHEN, "on")
    assert scheduler.next_run_for_frame("F1") is not None


async def test_next_change_is_empty_while_the_album_has_no_picture_to_send(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = FakeLibrary({"A": []})
    scheduler, queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(_rotation())
    assert scheduler.next_run_for_frame("F1") is not None
    await scheduler.tick()
    assert queues["F1"].submitted == []
    assert scheduler.next_run_for_frame("F1") is None
    # A picture lands in the album: the next tick sends it and the plan is back.
    library._albums["A"].append("i1")
    freezer.tick(timedelta(minutes=1))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    planned = scheduler.next_run_for_frame("F1")
    assert planned is not None
    assert planned[0] == dt_util.now() + timedelta(minutes=15)
