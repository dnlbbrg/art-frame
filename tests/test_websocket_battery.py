"""Websocket tests for the battery runtime forecast."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.battery_store import BatteryReadings
from tests.battery_synthetic import simulate
from tests.panel_support import FakeRuntime, setup_panel
from tests.rule_support import times
from tests.test_websocket import call


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


# ------------------------------------------------------------------ battery runtime


async def _with_split_history(hass: HomeAssistant, rt: FakeRuntime) -> None:
    """Give F1 eight days of readings with busy and quiet days, so the forecast has a split."""
    start = dt_util.utcnow() - timedelta(days=8)
    samples, refreshes = simulate(
        start,
        8,
        start_level=45,
        idle_per_day=0.4,
        per_refresh=0.05,
        refreshes_per_day=lambda d: 96 if d % 2 == 0 else 24,
        store=True,
    )
    readings = BatteryReadings(hass)
    await readings.load(rt.frames)
    for sample in samples:
        readings.record_poll("F1", sample.level, sample.at)
        if sample.until is not None:
            readings.record_poll("F1", sample.level, sample.until)
    for moment in refreshes:
        readings.record_refresh("F1", moment)
    rt.readings = readings


async def test_preview_usage_includes_battery_per_interval(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _with_split_history(hass, rt)
    album = await rt.library.create_album("A")
    rotation = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        **times(),
        "order": "shuffle",
        "enabled": True,
    }
    client = await hass_ws_client(hass)
    await call(client, {"type": "artframe_studio/rotation/upsert", "rotation": rotation})
    preview = await call(
        client, {"type": "artframe_studio/rotation/preview_usage", "rotation": rotation}
    )
    assert list(preview["result"]["battery"]) == ["F1"]
    rows = preview["result"]["battery"]["F1"]
    assert [r["per_day"] for r in rows] == [96, 48, 24, 8, 4, 2, 1]
    assert {r["method"] for r in rows} == {"split"}
    # Only the rate the scheduler runs (hourly) is tagged as the current one.
    assert [r["per_day"] for r in rows if r["current"]] == [24]
    # A slower change never shortens the runtime: the cautious end grows as the rate falls.
    lows = [r["days_low"] for r in rows]
    assert lows == sorted(lows)
    assert rows[0]["days_low"] < rows[-1]["days_low"]


async def test_preview_usage_leaves_out_intervals_faster_than_the_dwell(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _with_split_history(hass, rt)
    album = await rt.library.create_album("A")
    rotation = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": album.id,
        "interval_minutes": 60,
        **times(),
        "order": "shuffle",
        "enabled": True,
    }
    rt.scheduler.dwell_of = lambda rotation, device_id: timedelta(minutes=45)  # type: ignore[method-assign]
    client = await hass_ws_client(hass)
    preview = await call(
        client, {"type": "artframe_studio/rotation/preview_usage", "rotation": rotation}
    )
    assert [r["per_day"] for r in preview["result"]["battery"]["F1"]] == [24, 8, 4, 2, 1]


async def test_battery_runtime_command_makes_no_request(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    await _with_split_history(hass, rt)
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/battery_runtime", "device_id": "F1"})
    result = reply["result"]
    assert result["runtime"]["status"] in ("estimate", "lower_bound")
    assert result["runtime"]["low"] > 0
    # the collecting sentence needs what is missing and the day a first lower bound is possible
    assert {"missing_days", "missing_points", "bound_from"} <= set(result["runtime"])
    assert result["history"][0][0] == 45
    assert rt.openapi.commands == []  # type: ignore[attr-defined]
    assert all(c.polls == [] for c in rt.coordinators.values())  # type: ignore[attr-defined]
    unknown = await call(client, {"type": "artframe_studio/battery_runtime", "device_id": "ghost"})
    assert not unknown["success"]


async def test_battery_runtime_without_readings_is_empty(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    client = await hass_ws_client(hass)
    reply = await call(client, {"type": "artframe_studio/battery_runtime", "device_id": "F1"})
    assert reply["result"] == {"runtime": None, "history": [], "what_if": []}
