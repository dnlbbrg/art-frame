"""Shared helper of the limiter tests."""

from __future__ import annotations

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant


async def set_utc(hass: HomeAssistant, freezer: FrozenDateTimeFactory, when: str) -> None:
    """Switch Home Assistant to UTC and freeze the clock at ``when``."""
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to(when)
