"""The one-time battery backfill from the recorder."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.battery_history import async_backfill
from custom_components.artframe_studio.battery_runtime import Sample
from custom_components.artframe_studio.battery_store import BatteryReadings
from custom_components.artframe_studio.const import DOMAIN

DEVICE = "AA0000000001"
ENTITY = "sensor.hall_battery"
STATES = "homeassistant.components.recorder.history.state_changes_during_period"
STATISTICS = "homeassistant.components.recorder.statistics.statistics_during_period"
INSTANCE = "homeassistant.helpers.recorder.get_instance"


class FakeInstance:
    keep_days = 10

    async def async_add_executor_job(self, func: Any, *args: Any) -> Any:
        return func(*args)


@pytest.fixture
def recorder(hass: HomeAssistant) -> Any:
    """A loaded recorder with the frame's battery sensor in the registry."""
    hass.config.components.add("recorder")
    er.async_get(hass).async_get_or_create(
        "sensor", DOMAIN, f"{DEVICE}_battery", suggested_object_id="hall_battery"
    )
    with patch(INSTANCE, return_value=FakeInstance()):
        yield


async def _store(hass: HomeAssistant) -> BatteryReadings:
    readings = BatteryReadings(hass)
    await readings.load([DEVICE])
    return readings


def _state(level: str, at: datetime) -> Any:
    return SimpleNamespace(state=level, last_changed=at)


async def test_backfill_reads_state_changes_without_attributes(
    hass: HomeAssistant, recorder: None
) -> None:
    readings = await _store(hass)
    at = dt_util.utcnow() - timedelta(days=3)
    states = MagicMock(
        return_value={
            ENTITY: [
                _state("80", at),
                _state("unavailable", at),
                _state("79", at + timedelta(days=1)),
            ]
        }
    )
    with patch(STATES, states), patch(STATISTICS, return_value={}):
        await async_backfill(hass, readings, [DEVICE])
    assert [(s.level, s.until) for s in readings.readings(DEVICE)] == [(80, None), (79, None)]
    assert states.call_args.args[3] == ENTITY
    assert states.call_args.kwargs == {"no_attributes": True}


async def test_older_days_come_from_hourly_min_statistics_at_mid_hour(
    hass: HomeAssistant, recorder: None
) -> None:
    readings = await _store(hass)
    hour = (dt_util.utcnow() - timedelta(days=40)).replace(minute=0, second=0, microsecond=0)
    stats = MagicMock(
        return_value={ENTITY: [{"start": hour.timestamp(), "min": 61.0}, {"start": None, "min": 5}]}
    )
    with patch(STATES, return_value={}), patch(STATISTICS, stats):
        await async_backfill(hass, readings, [DEVICE])
    assert readings.readings(DEVICE) == [Sample(hour + timedelta(minutes=30), 61, None)]
    assert stats.call_args.args[4:] == ("hour", None, {"min"})


async def test_backfill_skipped_without_recorder(hass: HomeAssistant) -> None:
    readings = await _store(hass)
    with patch(STATES) as states:
        await async_backfill(hass, readings, [DEVICE])
    states.assert_not_called()
    assert not readings.backfilled(DEVICE)


async def test_backfill_runs_once(hass: HomeAssistant, recorder: None) -> None:
    readings = await _store(hass)
    at = dt_util.utcnow() - timedelta(days=2)
    states = MagicMock(return_value={ENTITY: [_state("80", at)]})
    with patch(STATES, states), patch(STATISTICS, return_value={}):
        await async_backfill(hass, readings, [DEVICE])
        await async_backfill(hass, readings, [DEVICE])
    assert states.call_count == 1
    assert len(readings.readings(DEVICE)) == 1


async def test_backfill_skipped_when_the_store_holds_two_weeks(
    hass: HomeAssistant, recorder: None
) -> None:
    readings = await _store(hass)
    now = datetime.now(UTC)
    readings.record_poll(DEVICE, 70, now - timedelta(days=15))
    readings.record_poll(DEVICE, 69, now)
    with patch(STATES) as states, patch(STATISTICS):
        await async_backfill(hass, readings, [DEVICE])
    states.assert_not_called()
    assert readings.backfilled(DEVICE)


async def test_a_failed_read_does_not_stop_setup_and_is_retried(
    hass: HomeAssistant, recorder: None
) -> None:
    readings = await _store(hass)
    with (
        patch(STATES, side_effect=RuntimeError("database busy")),
        patch(STATISTICS, return_value={}),
    ):
        await async_backfill(hass, readings, [DEVICE])
    assert not readings.backfilled(DEVICE)
