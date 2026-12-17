"""The frame list of the account: read from the cloud, cached from the last good start."""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryAuthFailed, ConfigEntryNotReady

from .api.errors import ApiAuthError, ApiBudgetError, ApiClockSkewError, ApiError, ApiLimitError
from .api.limiter import RequestLimiter
from .api.openapi import OpenApiClient
from .const import DOMAIN
from .repairs import (
    async_clear_clock_skew,
    async_raise_budget_exhausted,
    async_raise_clock_skew,
)
from .runtime import ArtFrameRuntime, load_frame_settings

_LOGGER = logging.getLogger(__name__)


def clock_skew_not_ready(err: ApiClockSkewError) -> ConfigEntryNotReady:
    """Return the retry notice of the integrations page, in the language of the reader."""
    return ConfigEntryNotReady(
        translation_domain=DOMAIN,
        translation_key="setup_clock_skew",
        translation_placeholders={"minutes": str(err.skew_minutes)},
    )


async def _list_devices(
    hass: HomeAssistant,
    openapi: OpenApiClient,
    limiter: RequestLimiter,
    share: int,
    cached: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], bool]:
    """Read the frames of the account; map failures to auth or not-ready errors.

    Returns the devices and whether they came from ``cached`` (the list of the last good
    start): without the cloud (budget, block, network) the entry still starts from it, with
    the frames unavailable until a poll is allowed again.
    """
    try:
        devices = await openapi.list_frames()
    except ApiClockSkewError as err:
        # The token is fine; a reauth would send the user to the SwitchBot app for nothing.
        async_raise_clock_skew(hass, err.skew_minutes)
        raise clock_skew_not_ready(err) from err
    except ApiAuthError as err:
        # The limiter already decided: a 401 for a token that worked recently is an
        # ApiLimitError (handled below), so this one is a real rejection.
        raise ConfigEntryAuthFailed("SwitchBot rejected the token or secret") from err
    except ApiBudgetError as err:
        async_raise_budget_exhausted(hass, limiter.used_today(), share)
        if cached:
            _LOGGER.warning("Starting from the saved frame list: %s", err)
            return cached, True
        retry = err.retry_after if isinstance(err, ApiLimitError) else None
        raise ConfigEntryNotReady(
            translation_domain=DOMAIN, translation_key="setup_no_requests", retry_after=retry
        ) from err
    except ApiError as err:
        if cached:
            _LOGGER.warning("Starting from the saved frame list: %s", err)
            return cached, True
        raise ConfigEntryNotReady(
            translation_domain=DOMAIN, translation_key="setup_cloud_unreachable"
        ) from err
    async_clear_clock_skew(hass)
    return devices, False


# In each frame's saved settings: its entry of the device list at the last good start.
CLOUD_KEY = "cloud"


def cached_devices(settings: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Return the device list saved by the last good start, in the shape the cloud sends."""
    return [
        {
            "deviceId": device_id,
            "deviceName": str(item[CLOUD_KEY].get("name") or device_id),
            "deviceType": str(item[CLOUD_KEY].get("type") or ""),
        }
        for device_id, item in settings.items()
        if isinstance(item.get(CLOUD_KEY), dict)
    ]


async def _remember_devices(runtime: ArtFrameRuntime, devices: list[dict[str, Any]]) -> None:
    """Save id, name and type of every listed frame; frames no longer listed are forgotten."""
    listed = {
        str(d["deviceId"]): {
            "name": str(d.get("deviceName") or ""),
            "type": str(d.get("deviceType") or ""),
        }
        for d in devices
    }
    async with runtime.settings_lock:
        stored = await load_frame_settings(runtime.settings_store)
        before = {k: dict(v) for k, v in stored.items()}
        for device_id in list(stored):
            if device_id not in listed:
                stored[device_id].pop(CLOUD_KEY, None)
                if not stored[device_id]:
                    del stored[device_id]
        for device_id, cloud in listed.items():
            stored[device_id] = {**stored.get(device_id, {}), CLOUD_KEY: cloud}
        if stored != before:
            await runtime.settings_store.async_save(stored)
