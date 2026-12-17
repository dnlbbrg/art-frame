"""Download pacing shared by every frame sync: one at a time, capped per local day."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util

from .const import FRAME_SYNC_DAILY_DOWNLOADS
from .storage import VersionedStore
from .store_data import stored_dict

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant
    from homeassistant.helpers.storage import Store


def next_midnight() -> datetime:
    """Return the next local midnight, when the daily cap starts again."""
    return dt_util.start_of_local_day(dt_util.now()) + timedelta(days=1)


class SyncPacer:
    """One download at a time across all frames, and a cap on downloads per local day."""

    def __init__(self, hass: HomeAssistant, cap: int = FRAME_SYNC_DAILY_DOWNLOADS) -> None:
        """Create the pacer; ``async_load`` reads today's tally."""
        self.lock = asyncio.Semaphore(1)
        self._cap = cap
        self._store: Store[dict[str, Any]] = VersionedStore(
            hass, "frame_sync_downloads", atomic_writes=True
        )
        self._day = ""
        self._count = 0
        self._loaded = False

    async def async_load(self) -> None:
        """Read today's tally once."""
        if self._loaded:
            return
        data = stored_dict(await self._store.async_load(), self._store.key)
        self._day = str(data.get("day", ""))
        self._count = int(data.get("count", 0))
        self._loaded = True

    def _roll(self) -> None:
        today = dt_util.now().date().isoformat()
        if self._day != today:
            self._day, self._count = today, 0

    def exhausted(self) -> bool:
        """Return True when today's background downloads are used up."""
        self._roll()
        return self._count >= self._cap

    def count(self) -> None:
        """Book one download (strict ones too, they are only never refused)."""
        self._roll()
        self._count += 1
        self._store.async_delay_save(self._data, 1)

    def _data(self) -> dict[str, Any]:
        return {"day": self._day, "count": self._count}

    async def async_flush(self) -> None:
        """Write the tally now (before a backup and on unload), not after the delay."""
        if self._loaded:
            await self._store.async_save(self._data())
