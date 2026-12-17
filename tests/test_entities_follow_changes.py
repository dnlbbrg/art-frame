"""Entities that follow the budget, the sleep plans, the albums and the interval range."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
import pytest

from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.runtime import SIGNAL_CHANGED
from tests.test_entities import GEN2, NOW, Album, _entity, _hub, _state, setup_entry


class FakePlaces:
    def __init__(self, *places: Any) -> None:
        self.places = list(places)

    async def list(self) -> list[Any]:
        return self.places


async def test_budget_sensor_shows_a_block_by_switchbot(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    sensor = _hub(hass, "sensor", "api_budget")
    assert _state(hass, sensor).state == "ok"
    runtime.limiter.note_upstream_refusal("429", 120)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "blocked"


async def _plan_switch(hass: HomeAssistant, plan_id: str) -> Any:
    await hass.async_block_till_done()
    return hass.states.get(_entity(hass, "switch", f"_plan_{plan_id}"))


async def test_unnamed_plan_switch_is_named_after_its_scope(hass: HomeAssistant) -> None:
    from custom_components.artframe_studio.models_schedule import SleepPlan  # noqa: PLC0415

    _, runtime = await setup_entry(hass, [GEN2])
    runtime.places = FakePlaces(SimpleNamespace(id="wall", name="Wohnzimmer"))
    sleep = runtime.scheduler.sleep
    for plan_id, target_type, target_id in (
        ("a", "home", None),
        ("b", "place", "wall"),
        ("c", "frame", GEN2.device_id),
    ):
        await sleep.upsert_plan(SleepPlan(plan_id, None, None, target_type, target_id, []))  # type: ignore[arg-type]
    names = [(await _plan_switch(hass, i)).attributes["friendly_name"] for i in "abc"]
    assert names == [
        "Hub Sleep time all frames",
        "Hub Sleep time Wohnzimmer",
        f"Hub Sleep time {GEN2.name}",
    ]


async def test_migrated_plan_switch_is_named_after_its_rotation(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    from custom_components.artframe_studio.models_schedule import SleepPlan  # noqa: PLC0415

    _, runtime = await setup_entry(hass, [GEN2])
    sleep = runtime.scheduler.sleep
    evening = Rotation("r1", "frame", GEN2.device_id, "a1", 60, "shuffle", True, name="Evening")
    monkeypatch.setattr(runtime.scheduler, "rotations", lambda: [evening])
    await sleep.upsert_plan(SleepPlan("m", None, "r1", "frame", GEN2.device_id, []))
    await sleep.upsert_plan(SleepPlan("gone", None, "r0", "home", None, []))
    assert (await _plan_switch(hass, "m")).attributes["friendly_name"] == (
        'Hub Sleep time from "Evening"'
    )
    # A rotation that is gone leaves the scope.
    assert (await _plan_switch(hass, "gone")).attributes["friendly_name"] == (
        "Hub Sleep time all frames"
    )


async def test_plan_switch_follows_a_rename_and_keeps_its_entity_id(hass: HomeAssistant) -> None:
    from custom_components.artframe_studio.models_schedule import SleepPlan  # noqa: PLC0415

    _, runtime = await setup_entry(hass, [GEN2])
    sleep = runtime.scheduler.sleep
    await sleep.upsert_plan(SleepPlan("n", "Nacht", None, "home", None, []))
    before = _entity(hass, "switch", "_plan_n")
    await sleep.upsert_plan(SleepPlan("n", "Schlaf", None, "home", None, []))
    assert (await _plan_switch(hass, "n")).attributes["friendly_name"] == "Hub Sleep time Schlaf"
    assert _entity(hass, "switch", "_plan_n") == before
    await sleep.upsert_plan(SleepPlan("n", None, None, "home", None, []))
    assert (await _plan_switch(hass, "n")).attributes["friendly_name"] == (
        "Hub Sleep time all frames"
    )
    registered = er.async_get(hass).async_get(before)
    assert registered is not None and registered.original_name == "Sleep time all frames"


async def test_album_select_follows_album_changes_without_a_status_update(
    hass: HomeAssistant, monkeypatch: pytest.MonkeyPatch
) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    select = "select.living_room_rotation_album"
    spring = [Album("a1", "Spring", None, [], NOW), Album("a3", "Autumn", None, [], NOW)]
    monkeypatch.setattr(runtime.library, "albums", AsyncMock(return_value=spring))
    async_dispatcher_send(hass, SIGNAL_CHANGED, "images", None)
    await hass.async_block_till_done()
    assert hass.states.get(select).attributes["options"] == ["Summer", "Winter"]  # type: ignore[union-attr]
    async_dispatcher_send(hass, SIGNAL_CHANGED, "albums", None)
    await hass.async_block_till_done()
    assert hass.states.get(select).attributes["options"] == ["Spring", "Autumn"]  # type: ignore[union-attr]
    await hass.services.async_call(
        "select", "select_option", {"entity_id": select, "option": "Autumn"}, blocking=True
    )
    assert runtime.scheduler.rotation_for_frame(GEN2.device_id).album_id == "a3"  # type: ignore[union-attr]


async def test_rotation_interval_accepts_the_longest_slideshow_of_the_panel(
    hass: HomeAssistant,
) -> None:
    await setup_entry(hass, [GEN2])
    number = "number.living_room_rotation_interval"
    await hass.services.async_call(
        "number", "set_value", {"entity_id": number, "value": 2880}, blocking=True
    )
    state = hass.states.get(number)
    assert state is not None
    assert (state.state, state.attributes["max"]) == ("2880", 10080)
