"""Shared setup of the rule preview and rotation wire websocket tests."""

from __future__ import annotations

from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant

# Example 1 of the spec: Kim comes every second weekend (Friday 16:00 to Sunday 18:00, counted
# from Saturday 19 December), and every Wednesday afternoon.
KIM: dict[str, Any] = {
    "id": "kim",
    "repeat": "weekly",
    "every": 2,
    "weekdays": [4],
    "start_date": "2026-12-19",
    "start": "16:00",
    "end": "18:00",
    "end_day": 2,
}
WED: dict[str, Any] = {
    "id": "wed",
    "repeat": "weekly",
    "every": 1,
    "weekdays": [2],
    "start_date": "2026-12-16",
    "start": "14:00",
    "end": "18:00",
    "end_day": 0,
}


async def admin_at_noon(
    hass: HomeAssistant, hass_ws_client: Any, freezer: FrozenDateTimeFactory
) -> Any:
    """Return an admin client at Wednesday 2026-12-16 12:00 in Berlin (the clock moves later)."""
    await hass.config.async_set_time_zone("Europe/Berlin")
    admin = await hass_ws_client(hass)
    freezer.move_to("2026-12-16 11:00:00+00:00")
    return admin
