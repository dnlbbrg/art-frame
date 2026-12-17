"""Names, rooms, floors and labels read from Home Assistant's registries."""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import timedelta
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import (
    area_registry as ar,
    device_registry as dr,
    entity_registry as er,
    floor_registry as fr,
    label_registry as lr,
)
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.artframe_studio import house
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.house import HouseWatcher, resolve_frame
from tests.panel_support import FakeRuntime, setup_panel

from .test_websocket import call


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> AsyncIterator[FakeRuntime]:
    """Return the fake runtime with two frames (F1, F2) that have devices in the registry."""
    runtime = await setup_panel(hass, tmp_path)
    entry = _entry(hass)
    for device_id in ("F1", "F2"):
        dr.async_get(hass).async_get_or_create(
            config_entry_id=entry.entry_id,
            identifiers={(DOMAIN, device_id)},
            name=f"Frame {device_id}",
        )
    yield runtime
    if runtime.house is not None:
        await runtime.house.async_stop()


def _entry(hass: HomeAssistant) -> ConfigEntry[Any]:
    return hass.config_entries.async_loaded_entries(DOMAIN)[0]


def _device(hass: HomeAssistant, device_id: str) -> dr.DeviceEntry:
    device = dr.async_get(hass).async_get_device_by_identifier(
        (DOMAIN, device_id), _entry(hass).entry_id
    )
    assert device is not None
    return device


def _resolve(hass: HomeAssistant, device_id: str = "F1", panel: str | None = None) -> Any:
    return resolve_frame(hass, _entry(hass).entry_id, device_id, f"Frame {device_id}", panel)


async def _start(hass: HomeAssistant, rt: FakeRuntime) -> HouseWatcher:
    watcher = HouseWatcher(hass, _entry(hass).entry_id, rt)
    rt.house = watcher
    await watcher.async_start()
    return watcher


async def _settle(hass: HomeAssistant) -> None:
    """Let the 250 ms debouncer fire."""
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=1))
    await hass.async_block_till_done()


# ------------------------------------------------------------------ resolution


async def test_name_by_user_wins(hass: HomeAssistant, rt: FakeRuntime) -> None:
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="Sofa")
    assert _resolve(hass, panel="Old")[:2] == ("Sofa", "ha")


async def test_whitespace_name_falls_through(hass: HomeAssistant, rt: FakeRuntime) -> None:
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="   ")
    assert _resolve(hass, panel="Old")[:2] == ("Old", "panel")
    assert _resolve(hass, panel="  ")[:2] == ("Frame F1", "device")


async def test_panel_name_then_switchbot_name(hass: HomeAssistant, rt: FakeRuntime) -> None:
    assert _resolve(hass, panel="Legacy")[:2] == ("Legacy", "panel")
    assert _resolve(hass)[:2] == ("Frame F1", "device")


async def test_frame_without_device_keeps_its_names(hass: HomeAssistant, rt: FakeRuntime) -> None:
    resolved = resolve_frame(hass, _entry(hass).entry_id, "NODEV", "Frame NODEV")
    assert resolved == ("Frame NODEV", "device", None, ())


async def test_unknown_area_id_is_none(hass: HomeAssistant, rt: FakeRuntime) -> None:
    area = ar.async_get(hass).async_create("Gone soon")
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, area_id=area.id)
    # the registry no longer knows the id the device still points at
    with patch.object(ar.AreaRegistry, "async_get_area", return_value=None):
        assert _resolve(hass).area_id is None


async def test_device_area_is_used(hass: HomeAssistant, rt: FakeRuntime) -> None:
    area = ar.async_get(hass).async_create("Wohnzimmer")
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, area_id=area.id)
    assert _resolve(hass).area_id == area.id


def _entity_in_area(hass: HomeAssistant, unique: str, area_id: str) -> None:
    entry = er.async_get(hass).async_get_or_create(
        "sensor",
        DOMAIN,
        unique,
        config_entry=_entry(hass),
        device_id=_device(hass, "F1").id,
        original_name=unique,
    )
    er.async_get(hass).async_update_entity(entry.entity_id, area_id=area_id)


async def test_entity_area_only_when_unanimous(hass: HomeAssistant, rt: FakeRuntime) -> None:
    areas = ar.async_get(hass)
    sofa, bed = areas.async_create("Sofa"), areas.async_create("Bett")
    _entity_in_area(hass, "a", sofa.id)
    _entity_in_area(hass, "b", sofa.id)
    assert _resolve(hass).area_id == sofa.id
    _entity_in_area(hass, "c", bed.id)
    assert _resolve(hass).area_id is None


async def test_device_area_beats_entity_areas(hass: HomeAssistant, rt: FakeRuntime) -> None:
    areas = ar.async_get(hass)
    sofa, bed = areas.async_create("Sofa"), areas.async_create("Bett")
    _entity_in_area(hass, "a", sofa.id)
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, area_id=bed.id)
    assert _resolve(hass).area_id == bed.id


@pytest.mark.parametrize(
    ("picture", "expected"),
    [
        ("/api/image/serve/abc123/original", "/api/image/serve/abc123/256x256"),
        ("/api/image/serve/abc123/512x512", "/api/image/serve/abc123/256x256"),
        ("https://example.com/room.jpg", None),
        ("data:image/png;base64,AAAA", None),
        ("/local/room.jpg", None),
        ("/api/image/serve/abc123", None),
        (None, None),
    ],
)
async def test_area_pictures(
    hass: HomeAssistant, rt: FakeRuntime, picture: str | None, expected: str | None
) -> None:
    ar.async_get(hass).async_create("Raum", picture=picture)
    assert house.build_home(hass, [])["areas"][0]["picture"] == expected


async def test_labels_carry_no_colour_and_only_used_ones(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    labels = lr.async_get(hass)
    family = labels.async_create("Familie", icon="mdi:account", color="blue")
    labels.async_create("Unused")
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, labels={family.label_id})
    resolved = _resolve(hass)
    assert resolved.label_ids == (family.label_id,)
    home = house.build_home(hass, [resolved])
    assert home["labels"] == [
        {"label_id": family.label_id, "name": "Familie", "icon": "mdi:account"}
    ]


async def test_home_keeps_ha_order_of_floors_and_areas(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    floors, areas = fr.async_get(hass), ar.async_get(hass)
    ground = floors.async_create("Erdgeschoss", level=0)
    upper = floors.async_create("Obergeschoss", level=1)
    areas.async_create("Küche", floor_id=ground.floor_id)
    areas.async_create("Bad", floor_id=upper.floor_id)
    home = house.build_home(hass, [])
    # whatever order HA keeps, the home record repeats it and never sorts
    assert [f["floor_id"] for f in home["floors"]] == [
        f.floor_id for f in floors.async_list_floors()
    ]
    assert [a["name"] for a in home["areas"]] == ["Küche", "Bad"]
    assert home["areas"][0]["floor_id"] == ground.floor_id


# ------------------------------------------------------------------ watcher


async def test_start_fills_home_and_frames(hass: HomeAssistant, rt: FakeRuntime) -> None:
    area = ar.async_get(hass).async_create("Wohnzimmer")
    dr.async_get(hass).async_update_device(
        _device(hass, "F1").id, area_id=area.id, name_by_user="Sofa"
    )
    await _start(hass, rt)
    assert rt.frames["F1"].name == "Sofa"
    assert rt.frames["F1"].name_source == "ha"
    assert rt.frames["F1"].area_id == area.id
    assert rt.frames["F2"].name == "Frame F2"
    assert [a["area_id"] for a in rt.home["areas"]] == [area.id]


async def _subscribe(hass: HomeAssistant, hass_ws_client: Any) -> Any:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    return client


async def _events(client: Any) -> list[dict[str, Any]]:
    """Return the events pushed so far (a bootstrap call marks the end)."""
    await client.send_json_auto_id({"type": "artframe_studio/bootstrap"})
    events = []
    while (msg := await client.receive_json())["type"] == "event":
        events.append(msg["event"])
    return events


async def test_three_events_make_one_home_push(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _start(hass, rt)
    client = await _subscribe(hass, hass_ws_client)
    areas = ar.async_get(hass)
    areas.async_create("Eins")
    areas.async_create("Zwei")
    areas.async_create("Drei")
    await _settle(hass)
    events = await _events(client)
    homes = [e for e in events if e["type"] == "home"]
    assert len(homes) == 1
    assert [a["name"] for a in homes[0]["home"]["areas"]] == ["Eins", "Zwei", "Drei"]


async def test_area_reorder_without_id_pushes_the_new_order(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    areas = ar.async_get(hass)
    first, second = areas.async_create("Eins"), areas.async_create("Zwei")
    await _start(hass, rt)
    assert [a["area_id"] for a in rt.home["areas"]] == [first.id, second.id]
    client = await _subscribe(hass, hass_ws_client)
    areas.async_reorder([second.id, first.id])
    await _settle(hass)
    homes = [e for e in await _events(client) if e["type"] == "home"]
    assert [a["area_id"] for a in homes[0]["home"]["areas"]] == [second.id, first.id]


async def test_foreign_device_event_pushes_nothing(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _start(hass, rt)
    client = await _subscribe(hass, hass_ws_client)
    foreign = dr.async_get(hass).async_get_or_create(
        config_entry_id=_entry(hass).entry_id, identifiers={("other", "x")}, name="Lamp"
    )
    dr.async_get(hass).async_update_device(foreign.id, name_by_user="Lampe")
    await _settle(hass)
    assert await _events(client) == []


async def test_rename_pushes_home_and_one_frame(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _start(hass, rt)
    client = await _subscribe(hass, hass_ws_client)
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="Sofa")
    await _settle(hass)
    events = await _events(client)
    frames = [e for e in events if e["type"] == "frame"]
    assert [e["entry"]["info"]["device_id"] for e in frames] == ["F1"]
    assert frames[0]["entry"]["info"]["name"] == "Sofa"
    assert frames[0]["entry"]["info"]["name_source"] == "ha"
    assert [e["type"] for e in events].count("home") == 1


async def test_stop_removes_the_listeners(hass: HomeAssistant, rt: FakeRuntime) -> None:
    watcher = await _start(hass, rt)
    await watcher.async_stop()
    ar.async_get(hass).async_create("Spät")
    await _settle(hass)
    assert rt.home["areas"] == []


# ------------------------------------------------------------------ bootstrap


async def test_bootstrap_and_member_get_the_same_home(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    floors, areas = fr.async_get(hass), ar.async_get(hass)
    floor = floors.async_create("Erdgeschoss")
    areas.async_create("Küche", floor_id=floor.floor_id)
    await _start(hass, rt)
    admin = await call(await hass_ws_client(hass), {"type": "artframe_studio/bootstrap"})
    member = await call(
        await hass_ws_client(hass, hass_read_only_access_token),
        {"type": "artframe_studio/bootstrap"},
    )
    assert admin["result"]["home"] == member["result"]["home"] == rt.home
    assert [f["name"] for f in admin["result"]["home"]["floors"]] == ["Erdgeschoss"]


# ------------------------------------------------------------------ frame/update


async def _update(client: Any, **fields: Any) -> dict[str, Any]:
    return await call(client, {"type": "artframe_studio/frame/update", "device_id": "F1", **fields})


async def test_update_name_writes_name_by_user_and_clears_the_panel_name(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _start(hass, rt)
    rt.panel_names["F1"] = "Old"
    await rt.settings_store.async_save({"F1": {"name": "Old", "mat_percent": 5.0}})
    reply = await _update(await hass_ws_client(hass), name="  Sofa ")
    assert reply["success"], reply
    assert _device(hass, "F1").name_by_user == "Sofa"
    assert reply["result"]["info"]["name"] == "Sofa"
    assert reply["result"]["info"]["name_source"] == "ha"
    assert await rt.settings_store.async_load() == {"F1": {"mat_percent": 5.0}}
    assert "F1" not in rt.panel_names


async def test_update_empty_name_clears_name_by_user(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="Sofa")
    await _start(hass, rt)
    reply = await _update(await hass_ws_client(hass), name="")
    assert reply["success"], reply
    assert _device(hass, "F1").name_by_user is None
    assert reply["result"]["info"]["name"] == "Frame F1"
    assert reply["result"]["info"]["name_source"] == "device"


async def test_update_area_writes_the_device_area(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    area = ar.async_get(hass).async_create("Büro")
    await _start(hass, rt)
    client = await hass_ws_client(hass)
    reply = await _update(client, area_id=area.id)
    assert reply["success"], reply
    assert _device(hass, "F1").area_id == area.id
    assert reply["result"]["info"]["area_id"] == area.id
    reply = await _update(client, area_id=None)
    assert reply["success"], reply
    assert _device(hass, "F1").area_id is None
    assert reply["result"]["info"]["area_id"] is None


async def test_update_unknown_area_is_refused_and_writes_nothing(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _start(hass, rt)
    reply = await _update(await hass_ws_client(hass), name="Sofa", area_id="ghost")
    assert not reply["success"]
    assert _device(hass, "F1").name_by_user is None
    assert _device(hass, "F1").area_id is None


async def test_update_refused_for_a_member(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    await _start(hass, rt)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await _update(client, area_id=None)
    assert reply["error"]["code"] == "unauthorized"


async def test_write_device_needs_a_device(hass: HomeAssistant, rt: FakeRuntime) -> None:
    with pytest.raises(ServiceValidationError):
        house.async_write_device(hass, _entry(hass).entry_id, "NODEV", name="x", set_name=True)


# ------------------------------------------------------------------ migration


async def test_migration_moves_the_panel_name_once(hass: HomeAssistant, rt: FakeRuntime) -> None:
    from custom_components.artframe_studio.migrations import _migrate_panel_names  # noqa: PLC0415

    rt.panel_names["F1"] = "Sofa"
    await rt.settings_store.async_save({"F1": {"name": "Sofa", "mat_percent": 2.0}})
    await _migrate_panel_names(hass, _entry(hass), rt)
    assert _device(hass, "F1").name_by_user == "Sofa"
    assert rt.panel_names == {}
    assert await rt.settings_store.async_load() == {"F1": {"mat_percent": 2.0}}
    # a second run finds nothing to move
    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="Renamed")
    await _migrate_panel_names(hass, _entry(hass), rt)
    assert _device(hass, "F1").name_by_user == "Renamed"


async def test_migration_keeps_an_existing_name_by_user(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    from custom_components.artframe_studio.migrations import _migrate_panel_names  # noqa: PLC0415

    dr.async_get(hass).async_update_device(_device(hass, "F1").id, name_by_user="Kept")
    rt.panel_names["F1"] = "Legacy"
    await _migrate_panel_names(hass, _entry(hass), rt)
    assert _device(hass, "F1").name_by_user == "Kept"
    assert rt.panel_names == {}
