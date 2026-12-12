"""One-time backfill of battery levels from the recorder.

A fresh install has no stored readings, but the recorder already holds the battery sensor's
history: every change for its keep window, hourly statistics for much longer. Both are read
once per frame, only when the local store holds less than ``MIN_STORED_DAYS`` for it.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util

from .battery_runtime import Sample
from .battery_store import KEEP_DAYS, BatteryReadings
from .const import DOMAIN
from .models import log_id

_LOGGER = logging.getLogger(__name__)

MIN_STORED_DAYS = 14
HOUR = timedelta(hours=1)


async def async_backfill(
    hass: HomeAssistant, readings: BatteryReadings, device_ids: list[str]
) -> None:
    """Fill the store from the recorder for each frame that is not done yet."""
    if "recorder" not in hass.config.components:
        return
    # PLC0415: the recorder is optional; its modules load only when it is set up.
    from homeassistant.helpers.recorder import get_instance  # noqa: PLC0415

    instance = get_instance(hass)
    registry = er.async_get(hass)
    now = dt_util.utcnow()
    for device_id in device_ids:
        if readings.backfilled(device_id):
            continue
        stored = readings.readings(device_id)
        if stored and now - stored[0].at >= timedelta(days=MIN_STORED_DAYS):
            readings.add_history(device_id, [])
            continue
        entity_id = registry.async_get_entity_id("sensor", DOMAIN, f"{device_id}_battery")
        if entity_id is None:
            continue
        end = stored[0].at if stored else now
        try:
            rows = await instance.async_add_executor_job(
                _read, hass, entity_id, now - timedelta(days=KEEP_DAYS), end, instance.keep_days
            )
        except Exception:
            # A failed read must not stop the setup; the next start tries again.
            _LOGGER.debug(
                "Could not read the battery history of %s", log_id(device_id), exc_info=True
            )
            continue
        readings.add_history(device_id, rows)


def _read(
    hass: HomeAssistant, entity_id: str, start: datetime, end: datetime, keep_days: int
) -> list[Sample]:
    """Return the sensor's levels: hourly minima for old days, every change for recent ones."""
    # PLC0415: the recorder is optional; its modules load only when it is set up.
    from homeassistant.components.recorder.history import (  # noqa: PLC0415
        state_changes_during_period,
    )
    from homeassistant.components.recorder.statistics import (  # noqa: PLC0415
        statistics_during_period,
    )

    recent_from = max(start, end - timedelta(days=keep_days))
    rows: list[Sample] = []
    if recent_from > start:
        stats = statistics_during_period(
            hass, start, recent_from, {entity_id}, "hour", None, {"min"}
        )
        for item in stats.get(entity_id, []):
            level = item.get("min")
            at = _moment(item.get("start"))
            if level is not None and at is not None:
                # shortcut: an hourly min hides a charge inside the hour and the exact drop
                # time, upgrade when the local store holds 120 days.
                rows.append(Sample(at + HOUR / 2, round(level)))
    states: dict[str, list[Any]] = state_changes_during_period(
        hass, recent_from, end, entity_id, no_attributes=True
    )
    for state in states.get(entity_id, []):
        try:
            rows.append(Sample(state.last_changed, int(float(state.state))))
        except TypeError, ValueError:
            continue
    return rows


def _moment(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if isinstance(value, int | float):
        return dt_util.utc_from_timestamp(value)
    return None
