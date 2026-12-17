"""One-time moves of data written by older versions: entry options and legacy panel names."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr

from .const import (
    CONF_DAILY_SHARE,
    DEFAULT_DAILY_SHARE,
    DOMAIN,
    MAX_DAILY_SHARE,
    MIN_DAILY_SHARE,
)
from .models import log_id
from .runtime import ArtFrameConfigEntry, ArtFrameRuntime

_LOGGER = logging.getLogger(__name__)


async def _migrate_panel_names(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, runtime: ArtFrameRuntime
) -> None:
    """Move legacy panel names into Home Assistant's name_by_user, once per frame.

    An existing name_by_user is kept. The stored panel name is dropped either way, so this
    finds nothing to do on the next start.
    """
    devices = dr.async_get(hass)
    for device_id, name in list(runtime.panel_names.items()):
        device = devices.async_get_device_by_identifier((DOMAIN, device_id), entry.entry_id)
        if device is None:
            continue
        if not device.name_by_user:
            devices.async_update_device(device.id, name_by_user=name)
            _LOGGER.info("Moved the panel name of %s to Home Assistant", log_id(device_id))
        await runtime.async_drop_panel_name(device_id)


def _normal_share(value: Any) -> int:
    """Return a stored daily share as whole hundreds within the allowed range."""
    try:
        share = int(value)
    except TypeError, ValueError:
        return DEFAULT_DAILY_SHARE
    return max(MIN_DAILY_SHARE, min(MAX_DAILY_SHARE, share // 100 * 100))


async def async_migrate_entry(hass: HomeAssistant, entry: ArtFrameConfigEntry) -> bool:
    """Bring an entry of an older version to the current one; refuse a newer major.

    1.1 -> 1.2: the options flow now only takes whole hundreds between the minimum and the
    maximum share; an older entry may hold any number. The plain text app password of old
    entries is not dropped here: it is the only way to get the first app token, so the
    setup drops it once a login worked or failed for good (``_drop_legacy_password``).
    """
    if entry.version > 1:
        return False
    if entry.minor_version < 2:
        options = dict(entry.options)
        if CONF_DAILY_SHARE in options:
            options[CONF_DAILY_SHARE] = _normal_share(options[CONF_DAILY_SHARE])
        hass.config_entries.async_update_entry(entry, options=options, minor_version=2)
    return True
