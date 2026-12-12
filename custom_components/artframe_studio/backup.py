"""Backup platform: write delayed saves to disk before Home Assistant copies /config."""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .const import DOMAIN


async def async_pre_backup(hass: HomeAssistant) -> None:
    """Flush the stores of every loaded entry. Library files are written synchronously."""
    for entry in hass.config_entries.async_loaded_entries(DOMAIN):
        await entry.runtime_data.async_flush()


async def async_post_backup(hass: HomeAssistant) -> None:
    """Nothing to resume: the pre-backup flush does not pause any writer."""
