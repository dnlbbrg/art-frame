"""Entities: the battery runtime sensor."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.const import EVENT_STATE_CHANGED
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.common import (
    async_capture_events,
    async_fire_time_changed,
)

from custom_components.artframe_studio.battery_runtime import Estimate, Reason, Status
from custom_components.artframe_studio.sensor import ArtFrameSensor
from tests.test_entities import GEN2, NOW, no_sidebar_panel, setup_entry

__all__ = ["no_sidebar_panel"]

# ------------------------------------------------------------------ battery runtime

RUNTIME = "sensor.living_room_battery_runtime"


def _forecast(days_low: float, **overrides: Any) -> Estimate:
    values: dict[str, Any] = {
        "status": Status.ESTIMATE,
        "now": NOW,
        "level": 19,
        "days": days_low + 0.3,
        "days_low": days_low,
        "days_high": days_low + 0.6,
        "window_days": 6.04,
        "drop_points": 31,
        "refreshes_per_day": 48.0,
        "method": "theil_sen",
    }
    values.update(overrides)
    return Estimate(**values)


async def test_battery_runtime_state_is_cautious_end_in_days(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = _forecast(3.56)
    runtime.frames[GEN2.device_id].coordinator.async_update_listeners()
    await hass.async_block_till_done()
    state = hass.states.get(RUNTIME)
    assert state is not None and state.state == "3"
    assert state.attributes["unit_of_measurement"] == "d"
    assert state.attributes["device_class"] == "duration"
    assert state.attributes["status"] == "estimate"
    assert (state.attributes["runtime_days"], state.attributes["runtime_high_days"]) == (4, 4)
    assert state.attributes["capped"] is False


@pytest.mark.parametrize(
    "status", [Status.COLLECTING, Status.RISING, Status.NOT_DRAINING, Status.NO_HISTORY]
)
async def test_battery_runtime_unknown_while_collecting(
    hass: HomeAssistant, status: Status
) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = Estimate(status, now=NOW, level=90, days_low=None)
    runtime.frames[GEN2.device_id].coordinator.async_update_listeners()
    await hass.async_block_till_done()
    state = hass.states.get(RUNTIME)
    assert state is not None and state.state == "unknown"
    assert state.attributes["status"] == status.value


async def test_battery_runtime_holds_the_counted_down_end_when_stale(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = Estimate(Status.STALE, now=NOW, days_low=2.4, stale_days=3)
    runtime.frames[GEN2.device_id].coordinator.async_update_listeners()
    await hass.async_block_till_done()
    assert hass.states.get(RUNTIME).state == "2"  # type: ignore[union-attr]


async def test_battery_runtime_unrecorded_attributes(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = _forecast(
        3.56, reason=Reason.SCHEDULE_CHANGED, status=Status.LOWER_BOUND
    )
    runtime.frames[GEN2.device_id].coordinator.async_update_listeners()
    await hass.async_block_till_done()
    attributes = set(hass.states.get(RUNTIME).attributes)  # type: ignore[union-attr]
    unrecorded = ArtFrameSensor._Entity__combined_unrecorded_attributes  # type: ignore[attr-defined]
    detail = {
        "reason",
        "window_days",
        "drop_points",
        "step",
        "charged_at",
        "refreshes_per_day",
        "method",
    }
    assert detail <= attributes and detail <= unrecorded
    assert {"status", "runtime_days", "runtime_high_days", "capped"}.isdisjoint(unrecorded)


async def test_battery_runtime_counts_down_hourly_without_poll(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to(NOW)
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = _forecast(3.56)
    runtime.frames[GEN2.device_id].coordinator.async_update_listeners()
    await hass.async_block_till_done()
    assert hass.states.get(RUNTIME).state == "3"  # type: ignore[union-attr]

    # A day passes without any poll: only the hourly tick can move the state.
    runtime.estimates[GEN2.device_id] = _forecast(2.56)
    at = NOW + timedelta(hours=1)
    freezer.move_to(at.replace(minute=7))
    async_fire_time_changed(hass, at.replace(minute=7, second=0))
    await hass.async_block_till_done()
    assert hass.states.get(RUNTIME).state == "2"  # type: ignore[union-attr]
    assert runtime.frames[GEN2.device_id].coordinator.refreshes == 0


async def test_unchanged_runtime_writes_no_new_state(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    runtime.estimates[GEN2.device_id] = _forecast(3.56)
    coordinator = runtime.frames[GEN2.device_id].coordinator
    coordinator.async_update_listeners()
    await hass.async_block_till_done()
    changes = async_capture_events(hass, EVENT_STATE_CHANGED)
    for _ in range(3):
        coordinator.async_update_listeners()
        await hass.async_block_till_done()
    assert [e for e in changes if e.data["entity_id"] == RUNTIME] == []
