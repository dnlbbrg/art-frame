"""Tests for the condition candidates, the rotation status and the missing entity repair."""

from __future__ import annotations

import asyncio
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant, State
from homeassistant.helpers import (
    area_registry as ar,
    entity_registry as er,
    issue_registry as ir,
)
import pytest

from custom_components.artframe_studio.condition_repairs import _start_condition_repairs
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.websocket_conditions import _labels
from tests.module_fakes import make_entry
from tests.panel_support import FakeRuntime, setup_panel

from .conditions_support import make_engine, presence
from .rule_support import entity_condition
from .test_scheduler import _make, _rotation, _unload_schedulers  # noqa: F401
from .test_websocket import call

CANDIDATES = "artframe_studio/conditions/candidates"


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


@pytest.fixture
async def client(hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any) -> Any:
    return await hass_ws_client(hass)


def _candidates(reply: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
    assert reply["success"], reply
    result: dict[str, list[dict[str, Any]]] = reply["result"]
    return result


def _ids(candidates: list[dict[str, Any]]) -> list[str]:
    return [c["entity_id"] for c in candidates]


# -------------------------------------------------------------------------------- candidates


async def test_candidates_lists_only_existing_persons_and_switches(
    hass: HomeAssistant, client: Any
) -> None:
    hass.states.async_set("person.kim", "home", {"friendly_name": "Kim"})
    hass.states.async_set("person.dan", "not_home", {"friendly_name": "daniel"})
    hass.states.async_set("input_boolean.guest", "off", {"friendly_name": "Gästemodus"})
    hass.states.async_set("binary_sensor.window", "on")
    hass.states.async_set("switch.fan", "off")
    hass.states.async_set("schedule.weekend", "on", {"friendly_name": "Wochenende"})
    # Other domains are not offered, and neither is what Home Assistant does not know.
    hass.states.async_set("light.hall", "on")
    hass.states.async_set("sensor.power", "12")
    result = _candidates(await call(client, {"type": CANDIDATES, "language": "de"}))
    # Sorted by name, case insensitive: "daniel" comes before "Kim".
    assert _ids(result["persons"]) == ["person.dan", "person.kim"]
    assert _ids(result["switches"]) == [
        "switch.fan",
        "input_boolean.guest",
        "binary_sensor.window",
        "schedule.weekend",
    ]
    guest = next(c for c in result["switches"] if c["entity_id"] == "input_boolean.guest")
    assert (guest["name"], guest["state"], guest["tracked"]) == ("Gästemodus", "off", False)


async def test_candidates_include_adds_an_entity_of_another_domain(
    hass: HomeAssistant, client: Any
) -> None:
    hass.states.async_set("light.hall", "on", {"friendly_name": "Flur"})
    hass.states.async_set("person.kim", "home")
    hass.states.async_set("switch.fan", "off")
    include = ["light.hall", "light.gone", "person.kim", "switch.fan", "not an id"]
    result = _candidates(
        await call(client, {"type": CANDIDATES, "language": "en", "include": include})
    )
    # A missing entity and a person are left out; one already offered is listed once.
    assert _ids(result["switches"]) == ["switch.fan", "light.hall"]
    assert (await call(client, {"type": CANDIDATES, "language": "en", "include": ["a.b"] * 11}))[
        "success"
    ] is False


@pytest.mark.parametrize(
    ("language", "door", "plain"),
    [
        ("de", ("Geöffnet", "Geschlossen"), ("Ein", "Aus")),
        ("en", ("Open", "Closed"), ("On", "Off")),
    ],
)
async def test_candidates_labels_binary_sensor_device_class_in_language(
    hass: HomeAssistant,
    client: Any,
    language: str,
    door: tuple[str, str],
    plain: tuple[str, str],
) -> None:
    hass.states.async_set("binary_sensor.door", "on", {"device_class": "door"})
    hass.states.async_set("input_boolean.guest", "on")
    result = _candidates(await call(client, {"type": CANDIDATES, "language": language}))
    labels = {c["entity_id"]: (c["on_label"], c["off_label"]) for c in result["switches"]}
    assert labels["binary_sensor.door"] == door
    assert labels["input_boolean.guest"] == plain


@pytest.mark.parametrize(("language", "words"), [("de", ("an", "aus")), ("en", ("on", "off"))])
def test_labels_fall_back_to_plain_words_without_translations(
    language: str, words: tuple[str, str]
) -> None:
    assert _labels({}, language, State("switch.fan", "on")) == words


async def test_candidates_reports_person_tracker(hass: HomeAssistant, client: Any) -> None:
    hass.states.async_set("person.kim", "home", {"device_trackers": ["device_tracker.phone"]})
    hass.states.async_set("person.dan", "home", {"device_trackers": []})
    hass.states.async_set("person.guest", "home")
    result = _candidates(await call(client, {"type": CANDIDATES, "language": "en"}))
    assert {c["entity_id"]: c["tracked"] for c in result["persons"]} == {
        "person.dan": False,
        "person.guest": False,
        "person.kim": True,
    }
    assert result["persons"][0]["on_label"] is None


async def test_candidates_names_the_area_of_the_entity_or_its_device(
    hass: HomeAssistant, client: Any
) -> None:
    kitchen = ar.async_get(hass).async_create("Küche")
    registry = er.async_get(hass)
    entry = registry.async_get_or_create(
        "input_boolean", "test", "guest", suggested_object_id="guest"
    )
    registry.async_update_entity(entry.entity_id, area_id=kitchen.id)
    hass.states.async_set("input_boolean.guest", "off")
    hass.states.async_set("switch.fan", "off")
    result = _candidates(await call(client, {"type": CANDIDATES, "language": "de"}))
    assert {c["entity_id"]: c["area"] for c in result["switches"]} == {
        "input_boolean.guest": "Küche",
        "switch.fan": None,
    }


async def test_candidates_is_admin_only(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    user = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await call(user, {"type": CANDIDATES, "language": "en"})
    assert reply["success"] is False
    assert reply["error"]["code"] == "unauthorized"


# -------------------------------------------------------------------------------- the status


async def test_bootstrap_and_subscribe_carry_rotation_status(
    hass: HomeAssistant, client: Any, rt: FakeRuntime
) -> None:
    hass.states.async_set("input_boolean.guest", "off")
    hass.states.async_set("person.kim", "home", {"friendly_name": "Kim"})
    rt.scheduler.conditions = make_engine(hass)  # type: ignore[attr-defined]
    held = _rotation(id="held", conditions=entity_condition("input_boolean.guest"))
    home = _rotation(id="home", conditions=presence("home"))
    for rotation in (held, home, _rotation(id="free")):
        await rt.scheduler.upsert(rotation)
    rt.scheduler.conditions.watch(rt.scheduler.rotations())  # type: ignore[attr-defined]
    status = (await call(client, {"type": "artframe_studio/bootstrap"}))["result"][
        "rotation_status"
    ]
    assert status["held"] == {
        "holds": False,
        "conditions": [{"index": 0, "holds": False, "broken": False, "detail": None}],
    }
    assert status["home"]["conditions"][0]["detail"] == ["Kim"]
    assert status["free"] == {"holds": True, "conditions": []}

    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    await rt.scheduler.upsert(
        _rotation(id="late", conditions=entity_condition("input_boolean.guest"))
    )
    event = (await client.receive_json())["event"]
    assert event["type"] == "rotations"
    assert event["status"]["held"]["holds"] is False


async def test_status_event_pushed_when_evaluation_changes(
    hass: HomeAssistant, client: Any, rt: FakeRuntime
) -> None:
    hass.states.async_set("input_boolean.guest", "off")
    engine = make_engine(hass)
    rt.scheduler.conditions = engine  # type: ignore[attr-defined]
    await engine.async_load()
    await rt.scheduler.upsert(_rotation(conditions=entity_condition("input_boolean.guest")))
    engine.watch(rt.scheduler.rotations())
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    hass.states.async_set("input_boolean.guest", "on")
    async with asyncio.timeout(2):
        event = (await client.receive_json())["event"]
    assert event["type"] == "rotation_status"
    assert event["status"]["r1"]["holds"] is True
    engine.unload()


# --------------------------------------------------------------------------------- repair


async def test_repair_issue_for_missing_condition_created_and_deleted(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _queues = await _make(hass, freezer)
    runtime = SimpleNamespace(
        scheduler=scheduler, library=SimpleNamespace(album_names=lambda: {"A": "A"})
    )
    entry = make_entry()
    await _start_condition_repairs(hass, entry, runtime)  # type: ignore[arg-type]
    registry = ir.async_get(hass)
    issue_id = "condition_missing_r1_0"

    await scheduler.upsert(_rotation(conditions=entity_condition("input_boolean.guest")))
    issue = registry.async_get_issue(DOMAIN, issue_id)
    assert issue is not None
    assert issue.translation_key == "condition_missing"
    placeholders = issue.translation_placeholders or {}
    assert (placeholders["rotation"], placeholders["entity"]) == ("A", "input_boolean.guest")
    assert issue.learn_more_url.endswith("#repair-condition_missing")
    assert not issue.is_fixable

    # It heals when the entity returns, and comes back when the entity is gone again.
    hass.states.async_set("input_boolean.guest", "on")
    await hass.async_block_till_done()
    assert registry.async_get_issue(DOMAIN, issue_id) is None
    hass.states.async_remove("input_boolean.guest")
    await hass.async_block_till_done()
    assert registry.async_get_issue(DOMAIN, issue_id) is not None

    # It goes with the condition, and with the rotation.
    await scheduler.upsert(_rotation())
    assert registry.async_get_issue(DOMAIN, issue_id) is None
    await scheduler.upsert(_rotation(conditions=entity_condition("input_boolean.guest")))
    assert registry.async_get_issue(DOMAIN, issue_id) is not None
    await scheduler.delete("r1")
    assert registry.async_get_issue(DOMAIN, issue_id) is None


async def test_no_repair_for_a_condition_that_only_does_not_hold(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _queues = await _make(hass, freezer)
    runtime = SimpleNamespace(
        scheduler=scheduler, library=SimpleNamespace(album_names=lambda: {"A": "A"})
    )
    await _start_condition_repairs(hass, make_entry(), runtime)  # type: ignore[arg-type]
    hass.states.async_set("input_boolean.guest", "off")
    await scheduler.upsert(_rotation(conditions=entity_condition("input_boolean.guest")))
    assert not [i for i in ir.async_get(hass).issues.values() if i.domain == DOMAIN]
    assert isinstance(scheduler.rotations()[0], Rotation)
