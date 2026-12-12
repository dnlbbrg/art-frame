"""When each frame's reported image began, kept across restarts.

The coordinator only knows when the reported image changed while it was running. This
store keeps the last reported object key and its ``shown_since`` per frame, so a restart
that finds the same image again keeps the moment of the change instead of forgetting it.
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .models import log_id
from .storage import VersionedStore

_LOGGER = logging.getLogger(__name__)

SAVE_DELAY_SECONDS = 5


class ShownSinceStore:
    """Last reported object key and its shown_since (or None) per frame."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Create the store; call ``load`` once before use."""
        self._store: Store[dict[str, Any]] = VersionedStore(hass, "shown_since", atomic_writes=True)
        self._data: dict[str, tuple[str, datetime | None]] = {}

    async def load(self, device_ids: Iterable[str]) -> None:
        """Read the stored entries of these frames; entries of removed frames are dropped."""
        raw = await self._store.async_load()
        known = set(device_ids)
        self._data = {}
        if not isinstance(raw, dict):
            raw = {}
        for device_id, item in raw.items():
            if device_id not in known:
                continue
            parsed = _parse(item)
            if parsed is None:
                _LOGGER.debug("Ignoring an unreadable shown_since entry of %s", log_id(device_id))
                continue
            self._data[device_id] = parsed
        if set(raw) != set(self._data):
            self._schedule_save()

    def shown_since(self, device_id: str, object_key: str) -> datetime | None:
        """Return the stored start of this image, None when another image was stored."""
        stored = self._data.get(device_id)
        if stored is None or stored[0] != object_key:
            return None
        return stored[1]

    def remember(self, device_id: str, object_key: str, since: datetime | None) -> None:
        """Keep the reported image and its start; saved with a short delay."""
        if self._data.get(device_id) == (object_key, since):
            return
        self._data[device_id] = (object_key, since)
        self._schedule_save()

    async def async_flush(self) -> None:
        """Write the entries now instead of after the save delay (before a backup)."""
        await self._store.async_save(self._serialize())

    def _schedule_save(self) -> None:
        self._store.async_delay_save(self._serialize, SAVE_DELAY_SECONDS)

    def _serialize(self) -> dict[str, Any]:
        return {
            device_id: {
                "object_key": key,
                "shown_since": since.isoformat() if since is not None else None,
            }
            for device_id, (key, since) in self._data.items()
        }


def _parse(item: Any) -> tuple[str, datetime | None] | None:
    """Return (object_key, shown_since) of a stored entry, None when it is unreadable."""
    if not isinstance(item, dict):
        return None
    key = item.get("object_key")
    raw_since = item.get("shown_since")
    if not isinstance(key, str) or not key:
        return None
    if raw_since is None:
        return key, None
    try:
        since = dt_util.parse_datetime(raw_since) if isinstance(raw_since, str) else None
    except ValueError:
        return None
    if since is None or since.tzinfo is None:
        return None
    return key, since
