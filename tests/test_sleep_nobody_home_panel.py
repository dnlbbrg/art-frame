"""Tests for the switch, the panel command, the store and the words of nobody home."""

from __future__ import annotations

from datetime import date
import json
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio.sleep import SleepManager

from .panel_support import FakeRuntime, setup_panel
from .test_entities import GEN1, GEN2, _entity, no_sidebar_panel, setup_entry  # noqa: F401
from .test_scheduler import FakePlaces
from .test_websocket import call

BASE = Path(__file__).parent.parent / "custom_components" / "artframe_studio"
TODAY = date(2026, 12, 14)  # a Monday


async def test_ws_nobody_home_admin_only_and_readers_get_no_persons(
    hass: HomeAssistant,
    tmp_path: Path,
    hass_ws_client: Any,
    hass_read_only_access_token: str,
) -> None:
    rt: FakeRuntime = await setup_panel(hass, tmp_path)
    admin = await hass_ws_client(hass)
    reader = await hass_ws_client(hass, hass_read_only_access_token)
    command = {"type": "artframe_studio/sleep/nobody_home"}
    refused = await call(reader, {**command, "device_ids": ["F1"]})
    assert refused["error"]["code"] == "unauthorized"
    assert rt.scheduler.sleep.nobody_home()[0] == []
    rt.scheduler.sleep.record_skipped_nobody_home("F1", dt_util.now().date(), 3)
    reply = await call(admin, {**command, "device_ids": ["F1"], "persons": ["person.kim"]})
    assert reply["result"] == {
        "device_ids": ["F1"],
        "persons": ["person.kim"],
        "away": False,
        "away_since": None,
        "skipped_30d": {"F1": 3},
    }
    # Each list replaces only itself.
    reply = await call(admin, {**command, "persons": []})
    assert (reply["result"]["device_ids"], reply["result"]["persons"]) == (["F1"], [])
    await call(admin, {**command, "persons": ["person.kim"]})
    for client, persons in ((admin, ["person.kim"]), (reader, [])):
        sleep = (await call(client, {"type": "artframe_studio/bootstrap"}))["result"]["sleep"]
        assert sleep["nobody_home"]["device_ids"] == ["F1"]
        assert sleep["nobody_home"]["persons"] == persons
    for bad in ({"persons": ["light.kitchen"]}, {"device_ids": ["nope"]}):
        assert (await call(admin, {**command, **bad}))["success"] is False


async def test_sleep_store_without_nobody_home_keys_loads(hass: HomeAssistant) -> None:
    store: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.sleep_nobody_home_old")
    await store.async_save(
        {
            "migrated_quiet_hours": True,
            "plans": [],
            "holds": [],
            "skipped": {"F1": {"2026-12-14": 2}},
        }
    )
    rotations: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_old")

    def manager() -> SleepManager:
        return SleepManager(hass, store, rotations, FakePlaces(), lambda: ["F1"])  # type: ignore[arg-type]

    sleep = manager()
    await sleep.async_load()
    assert sleep.nobody_home() == ([], [], False)
    assert sleep.skipped("F1", 7, TODAY) == 2
    # What it keeps and counts is stored beside the old keys and read back.
    await sleep.set_nobody_home(["F1"], ["person.kim"])
    await sleep.keep_picture("F1", "kept", "cover")
    sleep.record_skipped_nobody_home("F1", TODAY, 4)
    await sleep.async_flush()
    again = manager()
    await again.async_load()
    assert again.nobody_home() == (["F1"], ["person.kim"], False)
    assert again.skipped_nobody_home("F1", 30, TODAY) == 4
    assert await again.take_kept("F1") == ("kept", "cover")


def test_translations_have_the_switch_the_errors_and_the_repair() -> None:
    exceptions = [
        "interval_too_short",
        "interval_too_long",
        "rule_invalid",
        "rule_no_days",
        "rule_empty",
        "rule_ends_before_start",
        "rule_too_long",
        "rule_dates",
        "rule_far",
        "rule_never",
        "rule_too_many",
        "rule_exceptions",
        "rule_album_source",
        "rule_outside_needs_album",
        "condition_duplicate",
        "invalid_condition",
        "condition_entity_domain",
        "invalid_person",
        "logbook_held_nobody_home",
    ]
    for path in ("strings.json", "translations/en.json", "translations/de.json"):
        texts = json.loads((BASE / path).read_text())
        assert texts["entity"]["switch"]["nobody_home"]["name"], path
        for key in exceptions:
            assert texts["exceptions"][key]["message"], (path, key)
        assert texts["issues"]["condition_missing"]["title"], path
        assert "invalid_only_when" not in texts["exceptions"], path
    de = json.loads((BASE / "translations/de.json").read_text())
    assert de["entity"]["switch"]["nobody_home"]["name"] == "Pausieren, wenn niemand zu Hause ist"
    assert de["exceptions"]["logbook_held_nobody_home"]["message"] == (
        "Zurückgehalten, weil niemand zu Hause ist"
    )


async def test_nobody_home_switch_entity_turns_frame_on_and_off(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN1, GEN2])
    sleep = runtime.scheduler.sleep
    switches = {
        f.device_id: _entity(hass, "switch", f"{f.device_id}_nobody_home") for f in (GEN1, GEN2)
    }
    registry = er.async_get(hass)
    for device_id, entity_id in switches.items():
        entry = registry.async_get(entity_id)
        assert entry is not None
        assert entry.unique_id == f"hub_{device_id}_nobody_home"
        assert entry.entity_category == "config"
        assert hass.states.get(entity_id).state == "off"  # type: ignore[union-attr]
    on = switches[GEN2.device_id]
    other = switches[GEN1.device_id]
    await hass.services.async_call("switch", "turn_on", {"entity_id": other}, blocking=True)
    await hass.services.async_call("switch", "turn_on", {"entity_id": on}, blocking=True)
    assert sleep.nobody_home()[0] == sorted([GEN1.device_id, GEN2.device_id])
    await hass.services.async_call("switch", "turn_off", {"entity_id": other}, blocking=True)
    assert hass.states.get(on).state == "on"  # type: ignore[union-attr]
    assert hass.states.get(switches[GEN1.device_id]).state == "off"  # type: ignore[union-attr]
    assert sleep.nobody_home()[0] == [GEN2.device_id]
    await hass.services.async_call("switch", "turn_off", {"entity_id": on}, blocking=True)
    assert hass.states.get(on).state == "off"  # type: ignore[union-attr]
    assert sleep.nobody_home()[0] == []
