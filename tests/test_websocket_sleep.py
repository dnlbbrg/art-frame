"""Websocket tests for sleep plans, holds and the rotation figures they change."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.storage_rotations import rules_from_windows
from tests.panel_support import FakeRuntime, setup_panel
from tests.test_websocket import call


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


# ------------------------------------------------------------------------------------ sleep


def _sleep_plan(**kw: Any) -> dict[str, Any]:
    plan: dict[str, Any] = {
        "id": "night",
        "name": "Nacht",
        "origin_rotation_id": None,
        "target_type": "home",
        "target_id": None,
        "windows": [{"days": [0, 1, 2, 3, 4, 5, 6], "start": "22:00", "end": "07:00"}],
        "enabled": True,
    }
    plan.update(kw)
    return plan


async def _real_scheduler(hass: HomeAssistant, rt: FakeRuntime) -> None:
    from custom_components.artframe_studio.api.limiter import RequestLimiter  # noqa: PLC0415
    from custom_components.artframe_studio.scheduler import RotationScheduler  # noqa: PLC0415

    scheduler = RotationScheduler(
        hass,
        Store(hass, 1, "artframe_studio.ws_sleep_rotations"),
        rt.queues,  # type: ignore[arg-type]
        rt.library,
        RequestLimiter(hass, 5000),
        rt.places,
        sleep=rt.scheduler.sleep,
        daily_share=5000,
    )
    await scheduler.load()
    scheduler.unload()
    rt.scheduler = scheduler


async def test_sleep_plan_upsert_requires_admin(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for payload in (
        {"type": "artframe_studio/sleep/plan_upsert", "plan": _sleep_plan()},
        {"type": "artframe_studio/sleep/plan_preview", "plan": _sleep_plan()},
        {"type": "artframe_studio/sleep/plan_delete", "plan_id": "night"},
    ):
        assert (await call(user, payload))["error"]["code"] == "unauthorized"
    assert rt.scheduler.sleep.plans() == []
    admin = await hass_ws_client(hass)
    reply = await call(admin, {"type": "artframe_studio/sleep/plan_upsert", "plan": _sleep_plan()})
    assert reply["success"]
    assert [p.id for p in rt.scheduler.sleep.plans()] == ["night"]


async def test_sleep_entity_ids_come_from_the_registry(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    from homeassistant.helpers import entity_registry as er  # noqa: PLC0415

    from custom_components.artframe_studio.models_schedule import SleepPlan  # noqa: PLC0415

    await rt.scheduler.sleep.upsert_plan(SleepPlan.from_dict(_sleep_plan()))
    entry_id = hass.config_entries.async_entries("artframe_studio")[0].entry_id
    registry = er.async_get(hass)
    # Home Assistant names the ids in the server's language, whatever language the panel shows
    for platform, unique_id, object_id in (
        ("switch", f"{entry_id}_sleep", "art_frame_studio_ruhemodus"),
        ("switch", f"{entry_id}_plan_night", "art_frame_studio_ruhezeit_nachts"),
        ("switch", "F1_sleep", "flur_ruhemodus"),
        ("binary_sensor", "F1_asleep", "flur_ruht"),
    ):
        registry.async_get_or_create(
            platform, "artframe_studio", unique_id, suggested_object_id=object_id
        )
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/sleep/entity_ids"})
    assert reply["result"] == {
        "home": "switch.art_frame_studio_ruhemodus",
        "plans": {"night": "switch.art_frame_studio_ruhezeit_nachts"},
        "frames": {
            "F1": {"sleep": "switch.flur_ruhemodus", "asleep": "binary_sensor.flur_ruht"},
            "F2": {"sleep": None, "asleep": None},
        },
    }


async def test_sleep_plan_enable_and_away_open_to_users(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    from custom_components.artframe_studio.models_schedule import SleepPlan  # noqa: PLC0415

    await rt.scheduler.sleep.upsert_plan(SleepPlan.from_dict(_sleep_plan()))
    user = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await call(
        user, {"type": "artframe_studio/sleep/plan_enable", "plan_id": "night", "enabled": False}
    )
    assert reply["success"]
    assert not rt.scheduler.sleep.plans()[0].enabled
    until = (dt_util.utcnow() + timedelta(days=3)).isoformat()
    reply = await call(user, {"type": "artframe_studio/sleep/away", "until": until})
    assert reply["result"]["hold"]["source"] == "away"
    assert (await call(user, {"type": "artframe_studio/sleep/away", "until": None}))["result"] == {}
    assert rt.scheduler.sleep.holds() == []
    await rt.scheduler.sleep.add_hold(("home", None), None, "switch")
    assert (await call(user, {"type": "artframe_studio/sleep/wake"}))["success"]
    assert rt.scheduler.sleep.holds() == []


async def test_sleep_plan_upsert_returns_never_runs(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _real_scheduler(hass, rt)
    album = await rt.library.create_album("A")
    window = {"days": [0, 1, 2, 3, 4, 5, 6], "start": "23:00", "end": "05:00"}
    await rt.scheduler.upsert(
        Rotation.from_dict(
            {
                "id": "r1",
                "target_type": "frame",
                "target_id": "F1",
                "album_id": album.id,
                "interval_minutes": 60,
                "rules": rules_from_windows([window], [], "albums"),
                "order": "shuffle",
                "enabled": True,
            }
        )
    )
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/sleep/plan_upsert", "plan": _sleep_plan()})
    assert reply["result"]["never_runs"] == [{"rotation_id": "r1", "device_ids": ["F1"]}]


async def test_sleep_plan_preview_stores_nothing(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _real_scheduler(hass, rt)
    client = await hass_ws_client(hass)
    whole_day = {"days": [0, 1, 2, 3, 4, 5, 6], "start": "00:00", "end": "00:00"}
    reply = await call(
        client,
        {"type": "artframe_studio/sleep/plan_preview", "plan": _sleep_plan(windows=[whole_day])},
    )
    assert [f["asleep"] for f in reply["result"]["frames"]] == [True, True]
    assert rt.scheduler.sleep.plans() == []
    assert not rt.scheduler.sleep.asleep("F1", dt_util.now())


async def test_bootstrap_includes_sleep(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    client = await hass_ws_client(hass)
    await call(client, {"type": "artframe_studio/sleep/plan_upsert", "plan": _sleep_plan()})
    sleep = (await call(client, {"type": "artframe_studio/bootstrap"}))["result"]["sleep"]
    assert [p["id"] for p in sleep["plans"]] == ["night"]
    assert [f["device_id"] for f in sleep["frames"]] == ["F1", "F2"]
    assert set(sleep["frames"][0]) == {
        "device_id", "asleep", "reasons", "plan_ids", "until", "skipped_7d", "planned_7d",
        "planned_7d_without_sleep", "dead_rotation_ids", "battery",
    }  # fmt: skip
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id(
        {"type": "artframe_studio/sleep/plan_delete", "plan_id": "night"}
    )
    event = None
    while event is None:
        message = await client.receive_json()
        if message["type"] == "event" and message["event"]["type"] == "sleep":
            event = message["event"]
    assert event["sleep"]["plans"] == []


async def test_rotation_change_pushes_the_sleep_figures(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    """A schedule the sleep plans leave no minute is named in the next sleep event."""
    await _real_scheduler(hass, rt)
    album = await rt.library.create_album("A")
    client = await hass_ws_client(hass)
    await call(client, {"type": "artframe_studio/sleep/plan_upsert", "plan": _sleep_plan()})
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await client.receive_json())["success"]
    window = {"days": [0, 1, 2, 3, 4, 5, 6], "start": "23:00", "end": "05:00", "album_id": album.id}
    rotation = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        "windows": [window],
        "order": "shuffle",
        "enabled": True,
    }
    await client.send_json_auto_id(
        {"type": "artframe_studio/rotation/upsert", "rotation": rotation}
    )
    event = None
    for _ in range(8):
        try:
            message = await client.receive_json(timeout=2)
        except TimeoutError:
            break
        if message["type"] == "event" and message["event"]["type"] == "sleep":
            event = message["event"]
            break
    assert event is not None
    frames = {f["device_id"]: f for f in event["sleep"]["frames"]}
    assert frames["F1"]["dead_rotation_ids"] == ["r1"]


async def test_rotation_upsert_ignores_quiet_hours_key(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    album = await rt.library.create_album("A")
    client = await hass_ws_client(hass)
    rotation = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        "windows": [],
        "order": "shuffle",
        "quiet_hours": ["22:00", "07:00"],
        "enabled": True,
    }
    reply = await call(client, {"type": "artframe_studio/rotation/upsert", "rotation": rotation})
    assert reply["success"]
    assert not hasattr(rt.scheduler.rotations()[0], "quiet_hours")
    assert rt.scheduler.sleep.plans() == []
