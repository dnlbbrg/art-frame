"""Upkeep a running entry does on its own: the daily trash purge and the budget repair."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceEntry
from homeassistant.helpers.event import async_track_time_interval

from .const import DOMAIN
from .frame_targets import drop_frame_targets
from .library import Library
from .repairs import async_clear_budget_exhausted, async_raise_budget_exhausted
from .runtime import ArtFrameConfigEntry, async_notify_changed, async_notify_library

_LOGGER = logging.getLogger(__name__)

# How often images past the trash retention are deleted for good.
TRASH_PURGE_INTERVAL = timedelta(days=1)


def _start_trash_purge(hass: HomeAssistant, entry: ArtFrameConfigEntry, library: Library) -> None:
    """Empty the trash of images past the retention: once now, then once a day."""

    async def purge() -> None:
        before = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
        if not before or not await library.purge_trash():
            return
        after = {i.id for i in (await library.list(None, 10**9, view="trash"))[0]}
        _LOGGER.info("Deleted %d images that were in the trash too long", len(before - after))
        async_notify_library(hass, "deleted", sorted(before - after))
        async_notify_changed(hass, "albums")

    # Background tasks: a long purge must neither delay "Home Assistant started" nor an unload.
    # A cut at any point is repaired by the next load, the sidecars are the truth.
    @callback
    def daily(_now: datetime) -> None:
        entry.async_create_background_task(hass, purge(), "artframe_studio trash purge")

    entry.async_create_background_task(hass, purge(), "artframe_studio trash purge")
    entry.async_on_unload(async_track_time_interval(hass, daily, TRASH_PURGE_INTERVAL))


def _budget_repair(hass: HomeAssistant) -> Callable[[dict[str, Any]], None]:
    """Return a usage listener that keeps the budget repair in step with the day.

    It shows while SwitchBot blocks the account or our share is used up and goes once the
    day rolls over (or the block ends).
    """

    @callback
    def follow(usage: dict[str, Any]) -> None:
        if usage.get("state") in ("blocked", "exhausted"):
            async_raise_budget_exhausted(hass, int(usage["used"]), int(usage["share"]))
        else:
            async_clear_budget_exhausted(hass)

    return follow


async def async_remove_config_entry_device(
    hass: HomeAssistant, entry: ArtFrameConfigEntry, device: DeviceEntry
) -> bool:
    """Allow deleting the device of a frame the account no longer lists.

    The service device and every frame still listed stay: deleting them would only be undone
    by the next reload. While the entry is not loaded nothing is known, so nothing goes.
    The slideshows, sleep times and holds of a frame go with its device, not before: a frame
    missing from the list may be an outage.
    """
    runtime = getattr(entry, "runtime_data", None)
    ids = {i for domain, i in device.identifiers if domain == DOMAIN}
    if runtime is None or entry.entry_id in ids or ids & set(runtime.frames):
        return False
    for device_id in ids:
        await drop_frame_targets(runtime, device_id)
    return True
