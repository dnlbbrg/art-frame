"""Websocket command for the battery runtime forecast."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
import probatio

from .battery_model import Estimate
from .battery_what_if import WhatIf, what_if
from .const import DOMAIN
from .models_schedule import Rotation
from .runtime import ArtFrameRuntime, battery_generation
from .websocket_common import Connection, _require_frame, _rt

# The intervals the rotation editor offers, in minutes: 15 min to 1 day.
PRESET_INTERVALS = (15, 30, 60, 180, 360, 720, 1440)
# Two rates this close count as the same plan.
SAME_RATE = 0.05


def _what_if_wire(row: WhatIf, planned: float | None) -> dict[str, Any]:
    return {
        "per_day": row.refreshes_per_day,
        "days_low": row.days_low,
        "days_high": row.days_high,
        "method": row.method,
        "capped": row.capped,
        "current": planned is not None
        and abs(row.refreshes_per_day - planned) <= SAME_RATE * planned,
    }


def _battery_rows(rt: ArtFrameRuntime, rotation: Rotation, device_id: str) -> list[dict[str, Any]]:
    """Return the runtime at each editor interval the scheduler would run for this frame."""
    est = rt.battery_estimate(device_id)
    if est is None:
        return []
    gen = battery_generation(rt.frames[device_id])
    rows: list[dict[str, Any]] = []
    for minutes in PRESET_INTERVALS:
        # An interval faster than the dwell allows is never run, so it gets no row.
        if rt.scheduler.dwell_of(
            replace(rotation, interval_minutes=minutes), device_id
        ) > timedelta(minutes=minutes):
            continue
        row = what_if(est, 1440 / minutes, gen)
        if row is not None:
            rows.append(_what_if_wire(row, est.planned_refreshes_per_day))
    return rows


def _runtime_wire(est: Estimate) -> dict[str, Any]:
    """Return the estimate as the panel's BatteryRuntime."""

    def iso(value: Any) -> str | None:
        return value.isoformat() if value is not None else None

    return {
        "status": est.status.value,
        "reason": est.reason.value if est.reason else None,
        "level": est.level,
        "days": est.days,
        "low": est.days_low,
        "high": est.days_high,
        "capped": est.capped or est.capped_low,
        "step": est.step,
        "window_days": est.window_days,
        "drop_points": est.drop_points,
        "charged_at": iso(est.last_charge),
        "charge_from": est.charge_from,
        "charge_to": est.charge_to,
        "rising_since": iso(est.rising_since),
        "rising_from": est.rising_from,
        "last_seen": iso(est.last_seen),
        "method": est.method,
        "missing_days": est.missing_days,
        "missing_points": est.missing_points,
        "bound_from": iso(est.bound_from),
    }


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/battery_runtime", probatio.Required("device_id"): str}
)
@websocket_api.async_response
async def ws_battery_runtime(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Return a frame's battery forecast, its history and the plan's own rate; no request."""
    rt = _rt(hass)
    frame = _require_frame(rt, msg["device_id"])
    est = rt.battery_estimate(frame.device_id)
    if est is None:
        connection.send_result(msg["id"], {"runtime": None, "history": [], "what_if": []})
        return
    planned = est.planned_refreshes_per_day
    own = what_if(est, planned, battery_generation(frame)) if planned else None
    connection.send_result(
        msg["id"],
        {
            "runtime": _runtime_wire(est),
            "history": [
                [s.level, s.at.isoformat(), s.until.isoformat() if s.until else None]
                for s in (rt.readings.readings(frame.device_id) if rt.readings else [])
            ],
            "what_if": [_what_if_wire(own, planned)] if own is not None else [],
        },
    )
