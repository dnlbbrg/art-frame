"""Tests for how the scheduler follows the conditions of a slideshow."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any
from unittest.mock import AsyncMock

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.const import PRIORITY_MANUAL
from custom_components.artframe_studio.models import DeliveryPhase
from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.models_schedule import Condition
from custom_components.artframe_studio.runtime import async_notify_changed
from custom_components.artframe_studio.scheduler_windows import validate

from .conditions_support import ONLY_WHEN, presence
from .rule_support import entity_condition, times, window
from .test_scheduler import (
    ALL_DAYS,
    FakeLibrary,
    QueuedQueue,
    _make,
    _night,
    _rotation,
    _unload_schedulers,  # noqa: F401
)

GUEST = "input_boolean.guest"


def _queue(queues: dict[str, Any], device_id: str = "F1") -> QueuedQueue:
    queue = queues[device_id]
    assert isinstance(queue, QueuedQueue)
    return queue


# ------------------------------------------------------------------------------ the gate


@pytest.mark.parametrize(
    ("state", "runs"),
    [
        (None, False),  # the entity does not exist (yet, or any more)
        ("unavailable", False),
        ("unknown", False),
        ("off", False),
        ("home", False),  # only "on" opens the gate
        ("on", True),
    ],
)
async def test_entity_condition_gates_each_run_on_the_entity_state(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, state: str | None, runs: bool
) -> None:
    scheduler, queues = await _make(hass, freezer)
    if state is not None:
        hass.states.async_set(ONLY_WHEN, state)
    await scheduler.upsert(_rotation(conditions=entity_condition(ONLY_WHEN)))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == (1 if runs else 0)


async def test_entity_condition_resumes_when_the_entity_turns_on(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(ONLY_WHEN, "on")
    await scheduler.upsert(_rotation(conditions=entity_condition(ONLY_WHEN)))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    hass.states.async_set(ONLY_WHEN, "off")
    for _ in range(3):
        freezer.tick(timedelta(minutes=15))
        await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    hass.states.async_set(ONLY_WHEN, "unavailable")
    freezer.tick(timedelta(minutes=15))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    hass.states.async_set(ONLY_WHEN, "on")
    freezer.tick(timedelta(minutes=1))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 2
    # The dwell still applies once the gate is open again.
    freezer.tick(timedelta(minutes=1))
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 2


async def test_entity_condition_gates_only_its_own_rotation(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, devices=("F1", "F2"))
    hass.states.async_set(ONLY_WHEN, "off")
    await scheduler.upsert(_rotation(conditions=entity_condition(ONLY_WHEN)))
    await scheduler.upsert(_rotation(id="r2", target_id="F2"))
    await scheduler.tick()
    assert (len(queues["F1"].submitted), len(queues["F2"].submitted)) == (0, 1)


# ---------------------------------------------------------------------------- cancelling


@pytest.mark.parametrize("how", ["condition", "rule"])
async def test_leaving_a_rule_or_condition_cancels_only_this_rotations_queued_delivery(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, how: str
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True, devices=("F1", "F2"))
    hass.states.async_set(GUEST, "on")
    mine: dict[str, Any] = (
        {"conditions": entity_condition(GUEST)}
        if how == "condition"
        else times(window(ALL_DAYS, "11:00", "12:30"))
    )
    await scheduler.upsert(_rotation(interval_minutes=60, **mine))
    await scheduler.upsert(_rotation(id="r2", target_id="F2", interval_minutes=60))
    await scheduler.tick()
    assert (len(queues["F1"].submitted), len(queues["F2"].submitted)) == (1, 1)
    if how == "condition":
        hass.states.async_set(GUEST, "off")
    freezer.tick(timedelta(minutes=31))
    await scheduler.tick()
    assert _queue(queues, "F1").cancelled == [("d0", "not_active")]
    assert _queue(queues, "F2").cancelled == []
    # The dwell is given back: once the rotation is active again it changes at once.
    assert "r1:F1" not in scheduler._last_run
    assert "r2:F2" in scheduler._last_run


async def test_leaving_the_condition_keeps_an_uploading_delivery(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    hass.states.async_set(GUEST, "on")
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    await scheduler.tick()
    queue = _queue(queues)
    queue.set_phase(0, DeliveryPhase.UPLOADING)
    # A queue that would cancel anything: the scheduler must not even ask for an upload.
    queue.cancel = AsyncMock(return_value=True)  # type: ignore[method-assign]
    hass.states.async_set(GUEST, "off")
    await scheduler.tick()
    queue.cancel.assert_not_awaited()


async def test_cancelling_gives_back_the_dwell_of_the_run_before(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    hass.states.async_set(GUEST, "on")
    await scheduler.upsert(_rotation(interval_minutes=60, conditions=entity_condition(GUEST)))
    await scheduler.tick()
    _queue(queues).set_phase(0, DeliveryPhase.SHOWN)
    freezer.tick(timedelta(minutes=60))
    await scheduler.tick()
    assert scheduler._last_run["r1:F1"].hour == 13
    freezer.tick(timedelta(minutes=5))
    hass.states.async_set(GUEST, "off")
    await scheduler.tick()
    assert _queue(queues).cancelled == [("d1", "not_active")]
    assert scheduler._last_run["r1:F1"].hour == 12


async def test_not_active_cancel_does_not_count_as_skipped(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    hass.states.async_set(GUEST, "on")
    await scheduler.upsert(_rotation(interval_minutes=60, conditions=entity_condition(GUEST)))
    await scheduler.tick()
    hass.states.async_set(GUEST, "off")
    await scheduler.tick()
    assert _queue(queues).cancelled == [("d0", "not_active")]
    assert scheduler.sleep.skipped("F1", 7, date(2026, 12, 14)) == 0


# ---------------------------------------------------------------------- sleep and manual


async def test_sleep_wins_over_active_rules_and_conditions(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "on")
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.upsert(
        _rotation(conditions=entity_condition(GUEST), **times(window(ALL_DAYS, "00:00", "23:59")))
    )
    freezer.move_to("2026-12-14 23:00:00+00:00")
    await scheduler.tick()
    assert queues["F1"].submitted == []


async def test_active_rule_waits_for_sleep_and_changes_once_at_wake(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "on")
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.upsert(
        _rotation(conditions=entity_condition(GUEST), **times(window(ALL_DAYS, "00:00", "23:59")))
    )
    await hass.async_block_till_done()
    queues["F1"].submitted.clear()
    for text, sent in (
        ("2026-12-15 03:00:00", 0),
        ("2026-12-15 06:59:00", 0),
        ("2026-12-15 07:00:00", 1),
        ("2026-12-15 07:01:00", 1),
    ):
        freezer.move_to(f"{text}+00:00")
        await scheduler.tick()
        assert len(queues["F1"].submitted) == sent, text


async def test_manual_send_goes_through_outside_rules_and_conditions(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    hass.states.async_set(GUEST, "off")
    await scheduler.upsert(
        _rotation(conditions=entity_condition(GUEST), **times(window(ALL_DAYS, "13:00", "14:00")))
    )
    await scheduler.tick()
    freezer.tick(timedelta(minutes=1))
    await _queue(queues).submit("mine", priority=PRIORITY_MANUAL, source="service")
    await scheduler.tick()
    # The queue took it, the scheduler neither cancelled nor changed it, and it paused the frame.
    assert [(d, p) for _i, p, d in _queue(queues).submitted] == [("service", PRIORITY_MANUAL)]
    assert _queue(queues).cancelled == []
    assert scheduler.paused_until("F1") is not None


# ------------------------------------------------------------------------ plan and budget


async def test_budget_counts_conditions_as_always_holding(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _queues = await _make(hass, freezer)
    plain = await scheduler.preview(_rotation())
    held = await scheduler.preview(_rotation(conditions=presence("away")))
    assert held == plain


async def test_next_run_is_none_while_a_condition_does_not_hold(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _queues = await _make(hass, freezer)
    hass.states.async_set(GUEST, "off")
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    assert scheduler.next_run_for_frame("F1") is None
    assert scheduler.next_runs() == {}
    hass.states.async_set(GUEST, "on")
    assert scheduler.next_run_for_frame("F1") is not None


# ------------------------------------------------------------------------- validation


def test_validate_refuses_duplicate_kind_and_person_domain() -> None:
    twice = [*entity_condition(GUEST), *entity_condition("switch.fan")]
    with pytest.raises(ServiceValidationError, match="condition_duplicate"):
        validate(_rotation(conditions=twice))
    with pytest.raises(ServiceValidationError, match="condition_entity_domain"):
        validate(_rotation(conditions=entity_condition("person.kim")))


@pytest.mark.parametrize("entity_id", ["light.hall", "calendar.family", "schedule.weekend"])
def test_validate_accepts_an_entity_condition_of_any_other_domain(entity_id: str) -> None:
    validate(_rotation(conditions=entity_condition(entity_id)))
    validate(_rotation(conditions=[Condition(kind="entity", entity_id=entity_id, state="off")]))


# --------------------------------------------------------------------------- rule albums


def _album_rule(album_id: str) -> TimeRule:
    return TimeRule(
        id="r", weekdays=list(range(7)), start_date="2026-12-14", album_id=album_id, start="08:00"
    )


async def test_pruning_the_last_rule_album_resets_outside_to_hold(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = FakeLibrary({"A": ["i1"], "B": ["i2"]})
    scheduler, _queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(_rotation(rules=[_album_rule("B")], outside="source"))
    del library._albums["B"]
    async_notify_changed(hass, "albums")
    await hass.async_block_till_done()
    [rotation] = scheduler.rotations()
    assert (rotation.rules[0].album_id, rotation.outside) == ("", "hold")
    validate(rotation)  # the stored rotation passes its own validation


async def test_a_rule_album_that_is_left_keeps_outside_while_another_rule_has_one(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = FakeLibrary({"A": ["i1"], "B": ["i2"], "C": ["i3"]})
    scheduler, _queues = await _make(hass, freezer, library=library)
    second = TimeRule(**{**_album_rule("C").to_dict(), "id": "s"})
    await scheduler.upsert(_rotation(rules=[_album_rule("B"), second], outside="source"))
    del library._albums["B"]
    async_notify_changed(hass, "albums")
    await hass.async_block_till_done()
    [rotation] = scheduler.rotations()
    assert ([r.album_id for r in rotation.rules], rotation.outside) == (["", "C"], "source")


async def test_rule_album_of_deleted_album_is_pruned_at_load_and_on_album_change(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, hass_storage: dict[str, Any]
) -> None:
    first, _queues = await _make(hass, freezer, library=FakeLibrary({"A": ["i1"], "B": ["i2"]}))
    await first.upsert(_rotation(rules=[_album_rule("B")], outside="source"))
    first.unload()
    second, _queues = await _make(hass, freezer, library=FakeLibrary({"A": ["i1"]}))
    [rotation] = second.rotations()
    assert (rotation.rules[0].album_id, rotation.outside) == ("", "hold")
    # The pruning was saved: a library that knows the album again does not bring it back.
    second.unload()
    third, _queues = await _make(hass, freezer, library=FakeLibrary({"A": ["i1"], "B": ["i2"]}))
    assert third.rotations()[0].rules[0].album_id == ""
    await third.upsert(_rotation(rules=[_album_rule("B")], outside="source"))
    del third._library._albums["B"]  # type: ignore[attr-defined]
    async_notify_changed(hass, "albums")
    await hass.async_block_till_done()
    assert third.rotations()[0].rules[0].album_id == ""
