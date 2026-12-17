"""Walls over the websocket: delete with their targets, reorder, first wall, live photos."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from pathlib import Path
from typing import Any

from aiohttp import FormData
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.models_schedule import Rotation, SleepPlan
from tests.panel_support import FakeRuntime, png, setup_panel
from tests.test_websocket import call

BASE = "/api/artframe_studio"
PLACEMENT = {"device_id": "F1", "x": 0.2, "y": 0.2, "width": 0.1}


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime with views registered."""
    return await setup_panel(hass, tmp_path)


def _rotation(target_type: str, target_id: str) -> Rotation:
    return Rotation.from_dict(
        {
            "id": f"{target_type}:{target_id}",
            "target_type": target_type,
            "target_id": target_id,
            "album_id": "a",
            "interval_minutes": 60,
            "windows": [],
            "order": "shuffle",
            "enabled": True,
        }
    )


def _plan(plan_id: str, target_type: str, target_id: str | None) -> SleepPlan:
    return SleepPlan.from_dict(
        {
            "id": plan_id,
            "name": plan_id,
            "origin_rotation_id": None,
            "target_type": target_type,
            "target_id": target_id,
            "windows": [{"days": [0, 1, 2, 3, 4, 5, 6], "start": "22:00", "end": "07:00"}],
            "enabled": True,
        }
    )


async def _subscribe(hass: HomeAssistant, hass_ws_client: Any) -> Any:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    return client


async def _event(client: Any, kind: str) -> dict[str, Any]:
    async with asyncio.timeout(5):
        while (event := (await client.receive_json())["event"])["type"] != kind:
            pass
    return event  # type: ignore[no-any-return]


async def test_deleting_a_wall_takes_its_schedules_and_sleep_times_with_it(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    """No rotation or sleep plan is left aiming at a wall that is gone.

    Seen failing: without drop_place_targets in ws_place_delete the rotation, the plan and the
    hold stay and the reply has no counts.
    """
    wall = await rt.places.create("Wohnzimmer", "wand-akustik")
    other = await rt.places.create("Büro", "wand-regal")
    sleep = rt.scheduler.sleep
    await rt.scheduler.upsert(_rotation("place", wall.id))
    await rt.scheduler.upsert(_rotation("place", other.id))
    await rt.scheduler.upsert(_rotation("frame", "F1"))
    await sleep.upsert_plan(_plan("night-wall", "place", wall.id))
    await sleep.upsert_plan(_plan("night-other", "place", other.id))
    await sleep.upsert_plan(_plan("night-home", "home", None))
    await sleep.add_hold(("place", wall.id), dt_util.utcnow() + timedelta(days=1), "away")
    client = await _subscribe(hass, hass_ws_client)

    await client.send_json_auto_id({"type": "artframe_studio/place/delete", "place_id": wall.id})
    reply = await _event(client, "rotations")
    assert [r["id"] for r in reply["rotations"]] == [f"place:{other.id}", "frame:F1"]
    while True:
        message = await client.receive_json()
        if message["type"] == "result":
            break
    assert message["result"] == {"rotations": 1, "sleep_plans": 1}
    assert [p.id for p in sleep.plans()] == ["night-other", "night-home"]
    assert sleep.holds() == []
    assert [p.id for p in await rt.places.list()] == [other.id]


async def test_deleting_the_overview_keeps_what_targets_it(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await rt.places.ensure_defaults(list(rt.frames.values()), lambda _d: None)
    (overview,) = await rt.places.list()
    await rt.scheduler.upsert(_rotation("place", overview.id))
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/place/delete", "place_id": overview.id})
    assert not reply["success"]
    assert [r.id for r in rt.scheduler.rotations()] == [f"place:{overview.id}"]


async def test_reorder_stores_every_wall_in_one_step(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    """The listed walls take the order of the list, the unlisted follow, a bad list changes nothing.

    Seen failing: without OrderMixin.reorder the command is unknown, and with the unknown id
    check removed the bad list is stored half.
    """
    a = await rt.places.create("Flur", "wand-sideboard")
    b = await rt.places.create("Büro", "wand-akustik")
    c = await rt.places.create("Küche", "wand-regal")
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/place/reorder", "place_ids": [c.id, a.id]})
    assert [p["name"] for p in reply["result"]["places"]] == ["Küche", "Flur", "Büro"]
    assert [p.order for p in await rt.places.list()] == [0, 1, 2]
    for bad in ([b.id, "ghost"], [b.id, b.id]):
        reply = await call(client, {"type": "artframe_studio/place/reorder", "place_ids": bad})
        assert not reply["success"]
    assert [p.name for p in await rt.places.list()] == ["Küche", "Flur", "Büro"]


async def test_a_wall_comes_with_its_frames_or_not_at_all(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    """A first wall is created with its placements; a failing save leaves no empty wall.

    Seen failing: without the rollback in ws_place_create the empty wall stays after the
    failed save.
    """
    client = await hass_ws_client(hass)
    reply = await call(
        client,
        {
            "type": "artframe_studio/place/create",
            "name": "Flur",
            "background_id": "wand-akustik",
            "placements": [PLACEMENT],
        },
    )
    assert [p["device_id"] for p in reply["result"]["placements"]] == ["F1"]
    unknown = {**PLACEMENT, "device_id": "ghost"}
    reply = await call(
        client,
        {
            "type": "artframe_studio/place/create",
            "name": "Büro",
            "background_id": "wand-akustik",
            "placements": [unknown],
        },
    )
    assert not reply["success"]
    twice = await call(
        client,
        {
            "type": "artframe_studio/place/create",
            "name": "Küche",
            "background_id": "wand-akustik",
            "placements": [PLACEMENT, PLACEMENT],
        },
    )
    assert not twice["success"]
    assert [p.name for p in await rt.places.list()] == ["Flur"]


async def test_an_uploaded_photo_reaches_the_other_panels_before_its_wall(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, hass_ws_client
) -> None:
    """Upload, replace, edit and delete of an own photo are pushed as a backgrounds event.

    Seen failing: without the notify calls no backgrounds event arrives and the wait times out.
    """
    other = await _subscribe(hass, hass_ws_client)
    client = await hass_client()
    body = FormData()
    body.add_field("name", "Wohnzimmer")
    body.add_field("file", png(), filename="a.png", content_type="image/png")
    entry = (await (await client.post(f"{BASE}/background", data=body)).json())["background"]
    event = await _event(other, "backgrounds")
    assert entry["id"] in [b["id"] for b in event["backgrounds"]]
    assert "authSig=" in next(b for b in event["backgrounds"] if b["id"] == entry["id"])["url"]

    replace = FormData()
    replace.add_field("background_id", entry["id"])
    replace.add_field("file", png(size=(200, 200)), filename="b.png", content_type="image/png")
    assert (await client.post(f"{BASE}/background", data=replace)).status == 200
    event = await _event(other, "backgrounds")
    assert "v=2" in next(b for b in event["backgrounds"] if b["id"] == entry["id"])["url"]

    editor = await hass_ws_client(hass)
    reply = await call(
        editor,
        {
            "type": "artframe_studio/background/update",
            "background_id": entry["id"],
            "name": "Esszimmer",
        },
    )
    assert reply["success"]
    event = await _event(other, "backgrounds")
    assert next(b for b in event["backgrounds"] if b["id"] == entry["id"])["name"]["de"] == (
        "Esszimmer"
    )

    reply = await call(
        editor, {"type": "artframe_studio/background/delete", "background_id": entry["id"]}
    )
    assert reply["success"]
    event = await _event(other, "backgrounds")
    assert entry["id"] not in [b["id"] for b in event["backgrounds"]]
