"""System health: which integration, panel bundle and Home Assistant version are running."""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from homeassistant.components import system_health
from homeassistant.const import __version__ as HA_VERSION
from homeassistant.core import HomeAssistant, callback
from homeassistant.loader import async_get_integration

from .const import DOMAIN

# The built panel bundle and its lazy chunks.
FRONTEND_DIR = Path(__file__).parent / "frontend"


def bundle_hash(name: str = "artframe-studio.js", directory: Path = FRONTEND_DIR) -> str:
    """Return a short hash of a bundle file, stable until it changes; "dev" without one."""
    try:
        return hashlib.sha256((directory / name).read_bytes()).hexdigest()[:12]
    except OSError:
        return "dev"


async def async_versions(hass: HomeAssistant) -> dict[str, Any]:
    """Return the integration version, the panel bundle hash and the Home Assistant version."""
    integration = await async_get_integration(hass, DOMAIN)
    return {
        "version": str(integration.version or ""),
        "bundle": await hass.async_add_executor_job(bundle_hash),
        "ha_version": HA_VERSION,
    }


@callback
def async_register(hass: HomeAssistant, register: system_health.SystemHealthRegistration) -> None:
    """Register the info callback."""
    register.async_register_info(system_health_info)


async def system_health_info(hass: HomeAssistant) -> dict[str, Any]:
    """Return the versions shown under Settings, System, Repairs, System information."""
    return await async_versions(hass)
