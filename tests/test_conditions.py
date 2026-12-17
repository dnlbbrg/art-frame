"""Tests for the condition engine: who is home, which switches are on, and when that changes."""

from __future__ import annotations

from collections.abc import Generator
from datetime import datetime, timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.artframe_studio import conditions
from custom_components.artframe_studio.conditions import ConditionEngine
from custom_components.artframe_studio.models_schedule import Condition, Rotation

from .conditions_support import make_engine, presence
from .rule_support import entity_condition

NOON = "2026-12-14 12:00:00+00:00"
STORE_KEY = "artframe_studio.presence"


def _rotation(rotation_id: str = "r1", **kw: Any) -> Rotation:
    base: dict[str, Any] = {
        "id": rotation_id,
        "target_type": "frame",
        "target_id": "F1",
        "album_id": "A",
        "interval_minutes": 15,
        "order": "shuffle",
        "enabled": True,
    }
    return Rotation(**{**base, **kw})


_created: list[ConditionEngine] = []


@pytest.fixture(autouse=True)
def _unload_engines() -> Generator[None]:
    yield
    for engine in _created:
        engine.unload()
    _created.clear()


async def _engine(
    hass: HomeAssistant, *rotations: Rotation
) -> tuple[ConditionEngine, list[set[str]]]:
    """Return a loaded engine that watches the rotations, and the list its on_change fills."""
    calls: list[set[str]] = []
    engine = make_engine(hass, calls.append)
    _created.append(engine)
    await engine.async_load()
    engine.watch(rotations)
    return engine, calls


@pytest.fixture(autouse=True)
def _noon(freezer: FrozenDateTimeFactory) -> None:
    freezer.move_to(NOON)


@pytest.mark.parametrize(
    ("state", "holds"),
    [
        ("home", True),
        ("unknown", True),  # a broken tracker never stops a frame
        ("unavailable", True),
        ("not_home", False),
        ("work", False),  # a zone name is away
    ],
)
async def test_presence_home_counts_unknown_as_home(
    hass: HomeAssistant, state: str, holds: bool
) -> None:
    hass.states.async_set("person.kim", state)
    rotation = _rotation(conditions=presence("home"))
    engine, _ = await _engine(hass, rotation)
    assert engine.holds(rotation) is holds


async def test_presence_away_holds_only_after_15_minutes(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.states.async_set("person.kim", "not_home")
    rotation = _rotation(conditions=presence("away"))
    engine, calls = await _engine(hass, rotation)
    assert engine.holds(rotation) is False
    freezer.tick(timedelta(minutes=14, seconds=59))
    assert engine.holds(rotation) is False
    freezer.tick(timedelta(seconds=1))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    assert engine.holds(rotation) is True
    assert calls == [{"r1"}]


async def test_presence_away_ends_at_once_when_someone_returns(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.states.async_set("person.kim", "not_home")
    hass.states.async_set("person.dan", "not_home")
    rotation = _rotation(conditions=presence("away"))
    engine, _ = await _engine(hass, rotation)
    freezer.tick(timedelta(minutes=20))
    assert engine.holds(rotation) is True
    hass.states.async_set("person.dan", "home")
    assert engine.holds(rotation) is False
    await hass.async_block_till_done()
    # The break restarts the count: away again, it takes 15 minutes anew.
    hass.states.async_set("person.dan", "not_home")
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=14))
    assert engine.holds(rotation) is False


async def test_presence_away_since_survives_restart(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    since = dt_util.utcnow() - timedelta(minutes=20)
    hass_storage[STORE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": STORE_KEY,
        "data": {"away_since": {"*": since.isoformat()}},
    }
    hass.states.async_set("person.kim", "not_home")
    rotation = _rotation(conditions=presence("away"))
    store: Store[dict[str, Any]] = Store(hass, 1, STORE_KEY)
    engine = ConditionEngine(hass, store, lambda _ids: None)
    _created.append(engine)
    await engine.async_load()
    engine.watch([rotation])
    await hass.async_block_till_done()
    # The 20 minutes before the restart count: neither ended nor started again.
    assert engine.holds(rotation) is True
    assert hass_storage[STORE_KEY]["data"]["away_since"] == {"*": since.isoformat()}


async def test_presence_away_is_not_held_by_an_old_period_once_someone_is_home(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    since = dt_util.utcnow() - timedelta(minutes=20)
    hass_storage[STORE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": STORE_KEY,
        "data": {"away_since": {"*": since.isoformat()}},
    }
    hass.states.async_set("person.kim", "home")
    store: Store[dict[str, Any]] = Store(hass, 1, STORE_KEY)
    engine = ConditionEngine(hass, store, lambda _ids: None)
    _created.append(engine)
    await engine.async_load()
    # The period stored before the restart is stale: Kim came home meanwhile, nothing watches yet.
    assert engine.holds(_rotation(conditions=presence("away"))) is False


async def test_presence_away_since_is_written_when_the_period_starts_and_ends(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    store: Store[dict[str, Any]] = Store(hass, 1, STORE_KEY)
    engine = ConditionEngine(hass, store, lambda _ids: None)
    _created.append(engine)
    await engine.async_load()
    hass.states.async_set("person.kim", "not_home")
    engine.watch([_rotation(conditions=presence("away"))])
    await hass.async_block_till_done()
    assert hass_storage[STORE_KEY]["data"]["away_since"] == {"*": dt_util.utcnow().isoformat()}
    hass.states.async_set("person.kim", "home")
    await hass.async_block_till_done()
    assert hass_storage[STORE_KEY]["data"]["away_since"] == {}


async def test_presence_deleted_person_leaves_selection(hass: HomeAssistant) -> None:
    hass.states.async_set("person.kim", "not_home")
    chosen = _rotation(conditions=presence("home", ["person.gone", "person.kim"]))
    only_gone = _rotation("r2", conditions=presence("home", ["person.gone"]))
    engine, _ = await _engine(hass, chosen, only_gone)
    # The deleted person is skipped: only Kim counts, and she is away.
    assert engine.holds(chosen) is False
    # Nobody chosen is left, so every person counts.
    assert engine.holds(only_gone) is False
    hass.states.async_set("person.dan", "home")
    assert engine.holds(only_gone) is True


async def test_presence_names_the_counted_persons_who_are_home(hass: HomeAssistant) -> None:
    hass.states.async_set("person.kim", "home", {"friendly_name": "Kim"})
    hass.states.async_set("person.dan", "not_home", {"friendly_name": "Alex"})
    rotation = _rotation(conditions=presence("home"))
    engine, _ = await _engine(hass, rotation)
    [status] = engine.status(rotation).conditions
    assert (status.holds, status.broken, status.detail) == (True, False, ["Kim"])


@pytest.mark.parametrize(
    ("chosen", "state", "holds"),
    [
        ("on", "on", True),
        ("on", "off", False),
        ("on", "unavailable", False),
        ("on", "unknown", False),
        ("off", "off", True),
        ("off", "on", False),
    ],
)
async def test_entity_condition_on_and_off(
    hass: HomeAssistant, chosen: str, state: str, holds: bool
) -> None:
    hass.states.async_set("input_boolean.guest", state)
    condition = Condition(kind="entity", entity_id="input_boolean.guest", state=chosen)  # type: ignore[arg-type]
    rotation = _rotation(conditions=[condition])
    engine, _ = await _engine(hass, rotation)
    assert engine.holds(rotation) is holds


@pytest.mark.parametrize("entity_id", ["light.hall", "calendar.family", "group.guests"])
async def test_entity_condition_of_another_domain_holds_on_state_on(
    hass: HomeAssistant, entity_id: str
) -> None:
    rotation = _rotation(conditions=entity_condition(entity_id))
    engine, _ = await _engine(hass, rotation)
    hass.states.async_set(entity_id, "off")
    assert engine.holds(rotation) is False
    hass.states.async_set(entity_id, "on")
    assert engine.holds(rotation) is True


async def test_schedule_helper_counts_like_a_switch(hass: HomeAssistant) -> None:
    rotation = _rotation(conditions=entity_condition("schedule.weekend"))
    engine, calls = await _engine(hass, rotation)
    hass.states.async_set("schedule.weekend", "off")
    await hass.async_block_till_done()
    hass.states.async_set("schedule.weekend", "on")
    await hass.async_block_till_done()
    assert engine.holds(rotation) is True
    assert calls == [{"r1"}]


async def test_missing_entity_before_start_is_not_broken(hass: HomeAssistant) -> None:
    hass.set_state(CoreState.starting)
    rotation = _rotation(conditions=entity_condition("input_boolean.guest"))
    engine, _ = await _engine(hass, rotation)
    [status] = engine.status(rotation).conditions
    assert (status.holds, status.broken) == (False, False)
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    [status] = engine.status(rotation).conditions
    assert (status.holds, status.broken) == (False, True)


async def test_unload_after_the_started_event_removes_no_listener_twice(
    hass: HomeAssistant, caplog: pytest.LogCaptureFixture
) -> None:
    hass.set_state(CoreState.starting)
    engine, _ = await _engine(hass)
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    # Home Assistant dropped the one time listener when it fired: a second removal is an error.
    engine.unload()
    assert "Unable to remove unknown job listener" not in caplog.text


async def test_unload_before_the_started_event_removes_the_listener(hass: HomeAssistant) -> None:
    hass.set_state(CoreState.starting)
    engine, _ = await _engine(hass)
    engine.unload()
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    assert engine.presence_away([]) is False
    assert engine._started is False


async def test_missing_entity_after_start_is_broken_and_heals(hass: HomeAssistant) -> None:
    rotation = _rotation(conditions=entity_condition("input_boolean.guest"))
    engine, calls = await _engine(hass, rotation)
    [status] = engine.status(rotation).conditions
    assert (status.holds, status.broken) == (False, True)
    hass.states.async_set("input_boolean.guest", "on")
    await hass.async_block_till_done()
    [status] = engine.status(rotation).conditions
    assert (status.holds, status.broken) == (True, False)
    assert calls == [{"r1"}]


async def test_conditions_combine_with_and(hass: HomeAssistant) -> None:
    hass.states.async_set("person.kim", "home")
    hass.states.async_set("input_boolean.guest", "off")
    both = presence("home") + entity_condition("input_boolean.guest")
    rotation = _rotation(conditions=both)
    engine, _ = await _engine(hass, rotation)
    status = engine.status(rotation)
    assert (status.holds, [c.holds for c in status.conditions]) == (False, [True, False])
    hass.states.async_set("input_boolean.guest", "on")
    assert engine.holds(rotation) is True


async def test_a_rotation_without_conditions_holds(hass: HomeAssistant) -> None:
    rotation = _rotation()
    engine, _ = await _engine(hass, rotation)
    assert engine.status(rotation).holds is True


async def test_on_change_reports_rotations_that_start_holding(hass: HomeAssistant) -> None:
    hass.states.async_set("input_boolean.a", "off")
    hass.states.async_set("input_boolean.b", "on")
    first = _rotation("a", conditions=entity_condition("input_boolean.a"))
    second = _rotation("b", conditions=entity_condition("input_boolean.b"))
    engine, calls = await _engine(hass, first, second)
    hass.states.async_set("input_boolean.a", "on")
    await hass.async_block_till_done()
    # Only the one that went from not holding to holding is reported, once.
    assert calls == [{"a"}]
    hass.states.async_set("input_boolean.b", "off")
    await hass.async_block_till_done()
    assert calls == [{"a"}]
    assert engine.holds(second) is False


async def test_status_listeners_hear_every_change_of_a_status(hass: HomeAssistant) -> None:
    hass.states.async_set("input_boolean.a", "on")
    rotation = _rotation(conditions=entity_condition("input_boolean.a"))
    engine, calls = await _engine(hass, rotation)
    heard: list[bool] = []
    engine.async_add_listener(lambda: heard.append(engine.holds(rotation)))
    hass.states.async_set("input_boolean.a", "off")
    await hass.async_block_till_done()
    hass.states.async_set("input_boolean.a", "on")
    await hass.async_block_till_done()
    assert heard == [False, True]
    assert calls == [{"r1"}]


async def test_watch_listens_only_to_entities_of_running_rotations_and_persons(
    hass: HomeAssistant,
) -> None:
    hass.states.async_set("person.kim", "home")
    hass.states.async_set("input_boolean.other", "on")
    rotation = _rotation(conditions=entity_condition("input_boolean.guest"))
    engine = make_engine(hass)
    await engine.async_load()
    with patch.object(
        conditions,
        "async_track_state_change_event",
        wraps=conditions.async_track_state_change_event,
    ) as track:
        engine.watch([rotation])
    assert track.call_args.args[1] == ["input_boolean.guest", "person.kim"]


@pytest.mark.parametrize("change", [{"enabled": False}, {"mode": "static"}])
async def test_disabled_or_static_rotation_is_not_watched(
    hass: HomeAssistant, change: dict[str, Any]
) -> None:
    rotation = _rotation(conditions=entity_condition("input_boolean.guest"), **change)
    engine = make_engine(hass)
    _created.append(engine)
    await engine.async_load()
    with patch.object(conditions, "async_track_state_change_event") as track:
        engine.watch([rotation])
    track.assert_not_called()
    assert engine.status(rotation).holds is False
    assert engine.status(rotation).conditions == []


async def test_unload_stops_the_listeners_and_the_away_timer(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.states.async_set("person.kim", "not_home")
    rotation = _rotation(conditions=presence("away"))
    engine, calls = await _engine(hass, rotation)
    engine.unload()
    freezer.tick(timedelta(minutes=20))
    async_fire_time_changed(hass, dt_util.utcnow())
    hass.states.async_set("person.kim", "home")
    await hass.async_block_till_done()
    assert calls == []


def test_the_away_period_is_15_minutes() -> None:
    assert datetime(2026, 12, 14, 12, 15) - datetime(2026, 12, 14, 12, 0) == conditions.AWAY_AFTER
