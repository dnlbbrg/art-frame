"""Finishing what should be off a frame already: deletes it slept through, pictures left behind.

A Gen 1 frame can keep a picture its album lost, and that picture then takes a slot for good. The
sweep runs after an album listing, at most once an hour, and stops at the first picture the frame
does not let go of: it is asleep then, so the rest waits. An offline frame is left alone, and a
silent one is asked later and later.
"""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util

from .api.errors import ApiError
from .frame_delete import FrameRemoval, RemovalError
from .models import AlbumEntry, Capability, FrameInfo, log_id

if TYPE_CHECKING:
    from .api.app import AppClient
    from .api.app_frame import FrameStorage
    from .frame_sync import FrameSync

_LOGGER = logging.getLogger(__name__)

SWEEP_EVERY = timedelta(hours=1)


async def async_sweep(
    app: AppClient, sync: FrameSync, frame: FrameInfo, listed: list[AlbumEntry]
) -> None:
    """Sweep one frame when it is due; ``listed`` is the album that was just read."""
    if not frame.supports(Capability.DELETE):
        return
    await sync.map.note_online(online=sync.online)
    now = dt_util.utcnow()
    swept_at = sync.map.swept_at
    if (
        not listed
        or not sync.online
        or sync.map.quiet
        or (swept_at is not None and now - swept_at < SWEEP_EVERY)
        or sync.frame_lock.locked()
        or not app.calls_to_spare
    ):
        return
    sync.map.swept_at = now
    async with sync.frame_lock:
        try:
            await _Sweep(app, sync, frame).run(listed)
        except ApiError as err:
            _LOGGER.debug("Sweep of %s stopped: %s", log_id(frame.device_id), err)


class _Sweep(FrameRemoval):
    """One sweep of one frame."""

    async def run(self, listed: list[AlbumEntry]) -> None:
        """Finish pending deletes, then release what the frame holds without an album entry."""
        if self._frame.generation == 2:
            if self._map.pending and (album := await self.album()):
                await self._finish_pending(album, None)
            return
        if self._nothing_to_do(listed):
            return
        # Listed after the storage was read, so a picture that just arrived is in it.
        storage = await self.storage()
        album = await self.album()
        if not album:
            return
        self._map.note_unknown(storage, album)
        await self._map.save()
        if await self._finish_pending(album, storage):
            await self._release_left_behind(album, self.seen or storage)

    def _nothing_to_do(self, listed: list[AlbumEntry]) -> bool:
        """Return True when the last reading, a delivery made it, is recent and leaves no work."""
        storage, read_at = self._map.storage, self._map.storage_at
        return (
            storage is not None
            and read_at is not None
            and dt_util.utcnow() - read_at < SWEEP_EVERY
            and not self._map.pending
            and not self._map.unexplained(storage, listed)
            and not self.left_behind(listed, storage)
        )

    async def _finish_pending(self, album: list[AlbumEntry], storage: FrameStorage | None) -> bool:
        """Delete what waits for it. False: the frame did not let go, leave it alone for now."""
        entries = {e.album_id: e for e in album}
        left_behind = self.left_behind(album, storage) if storage else {}
        for album_id in sorted(self._map.pending):
            entry = entries.get(album_id)
            if entry is None:
                # One listing without it may be a partial reply, and what the frame still holds
                # is released below.
                index = self._map.entries.get(album_id, {}).get("image_index")
                if self._map.left(album_id) and index not in left_behind.values():
                    await self._settle(album_id, pending=False)
                continue
            try:
                if (await self.remove(entry)).state == "pending":
                    return False
            except RemovalError as err:
                _LOGGER.debug("Pending delete on %s waits: %s", log_id(self._id), err)
        return True

    async def _release_left_behind(self, album: list[AlbumEntry], storage: FrameStorage) -> None:
        for index in self.left_behind(album, storage).values():
            try:
                if not await self.release_lost(index, album, self.seen or storage):
                    return
            except RemovalError as err:
                _LOGGER.debug("A picture left behind on %s stays: %s", log_id(self._id), err)
            else:
                _LOGGER.info("Freed a slot of %s: its album lost that picture", log_id(self._id))
