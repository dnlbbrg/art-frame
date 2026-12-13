"""When each frame's reported image began, kept across restarts.

The coordinator only knows when the reported image changed while it was running. This
store keeps the last reported object key and its ``shown_since`` per frame, so a restart
that finds the same image again keeps the moment of the change instead of forgetting it.
A sibling store keeps when each frame was first seen offline, the same way.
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
        self._offline_store: Store[dict[str, Any]] = VersionedStore(
            hass, "offline_since", atomic_writes=True
        )
        self._offline: dict[str, datetime] = {}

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
        raw_offline = await self._offline_store.async_load()
        self._offline = {}
        if isinstance(raw_offline, dict):
            for device_id, value in raw_offline.items():
                since = _parse_time(value)
                if device_id in known and since is not None:
                    self._offline[device_id] = since
            if set(raw_offline) != set(self._offline):
                self._schedule_offline_save()

    def offline_since(self, device_id: str) -> datetime | None:
        """Return when the frame was first seen offline, None when none is stored."""
        return self._offline.get(device_id)

    def remember_offline(self, device_id: str, since: datetime | None) -> None:
        """Keep when the frame went offline (None once it is not offline); saved with a delay."""
        if self._offline.get(device_id) == since:
            return
        if since is None:
            del self._offline[device_id]
        else:
            self._offline[device_id] = since
        self._schedule_offline_save()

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
        await self._offline_store.async_save(self._serialize_offline())

    def _schedule_save(self) -> None:
        self._store.async_delay_save(self._serialize, SAVE_DELAY_SECONDS)

    def _schedule_offline_save(self) -> None:
        self._offline_store.async_delay_save(self._serialize_offline, SAVE_DELAY_SECONDS)

    def _serialize_offline(self) -> dict[str, Any]:
        return {device_id: since.isoformat() for device_id, since in self._offline.items()}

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
    since = _parse_time(raw_since)
    return None if since is None else (key, since)


def _parse_time(raw: Any) -> datetime | None:
    """Return the timezone aware time of a stored string, None when it is unreadable."""
    try:
        since = dt_util.parse_datetime(raw) if isinstance(raw, str) else None
    except ValueError:
        return None
    return since if since is not None and since.tzinfo is not None else None
