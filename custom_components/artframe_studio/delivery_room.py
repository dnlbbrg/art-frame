"""Making room in a full album: back every image up into the library, then delete the oldest."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util

from .api.errors import ApiError, ApiUnavailableError, FrameFullError
from .const import ALBUM_FRESHNESS_SECONDS, FRAME_ALBUM_LIMIT
from .frame_sync_copy import DiskFullSyncError, FrameSyncError
from .models import AlbumEntry, Delivery, DeliveryPhase, FrameInfo, log_id

if TYPE_CHECKING:
    from .api.app import AppClient
    from .api.openapi import OpenApiClient
    from .frame_sync import FrameSync

_LOGGER = logging.getLogger(__name__)


class BackupError(ApiError):
    """A frame image could not be copied into the library, so nothing may be deleted."""


class DiskFullBackupError(BackupError):
    """The server is below its disk reserve, so the frame backup and the delivery stop."""


class RoomMixin:
    """Frees one album slot before an upload, deleting only images that are backed up."""

    _ctx: dict[str, dict[str, Any]]
    _app: AppClient | None
    _openapi: OpenApiClient
    _album_listed_at: datetime | None
    sync: FrameSync
    frame: FrameInfo

    if TYPE_CHECKING:

        async def _set(self, delivery: Delivery, **changes: Any) -> Delivery: ...

        def _timing(self, delivery: Delivery, name: str, since: datetime) -> dict[str, float]: ...

        def _checkpoint(self, delivery: Delivery) -> None: ...

    async def _list_album(self) -> list[AlbumEntry]:
        assert self._app is not None
        entries = await self._app.list_album(self.frame.device_id)
        self._album_listed_at = dt_util.utcnow()
        return entries

    async def _make_room_if_full(self, delivery: Delivery, *, force: bool) -> Delivery:
        """Free one album slot when the album is full, deleting only backed up images."""
        try:
            entries = await self._list_album()
        except ApiError as err:
            if force:
                raise
            # The app API is optional: without a listing the upload goes ahead, and a 402
            # then asks again (with force) before anything is deleted.
            _LOGGER.debug("Album listing failed on %s: %s", log_id(self.frame.device_id), err)
            return delivery
        ctx = self._ctx[delivery.id]
        before = ctx.get("album_before")
        if before is not None and not ctx.get("evicted") and len(entries) < before:
            # A delete before the restart (or with a lost reply) already took effect.
            ctx["evicted"] = True
            return delivery
        if self._has_room(entries, force=force):
            return delivery
        t0 = dt_util.utcnow()
        delivery = await self._set(delivery, phase=DeliveryPhase.BACKING_UP)
        for _ in range(2):
            await self._back_up(entries)
            self._checkpoint(delivery)
            fresh = dt_util.utcnow() - (self._album_listed_at or dt_util.utcnow())
            if fresh <= timedelta(seconds=ALBUM_FRESHNESS_SECONDS):
                break
            entries = await self._list_album()
            if self._has_room(entries, force=force):
                return delivery
        else:
            raise BackupError("the album listing stayed stale")
        before = len(entries)
        delivery = await self._set(
            delivery,
            phase=DeliveryPhase.EVICTING,
            timings=self._timing(delivery, "backup", t0),
            ctx={"album_before": before},
        )
        t1 = dt_util.utcnow()
        try:
            await self._openapi.delete(self.frame.device_id, "oldest")
        except ApiUnavailableError:
            _LOGGER.debug("Delete reply lost for %s, relisting", delivery.id)
        after = await self._list_album()
        if len(after) >= before:
            raise BackupError("the frame did not delete an image")
        self._ctx[delivery.id]["evicted"] = True
        return await self._set(delivery, timings=self._timing(delivery, "evict", t1))

    @staticmethod
    def _has_room(entries: list[AlbumEntry], *, force: bool) -> bool:
        """Return True when the fresh listing shows a free slot, so nothing may be deleted.

        After a 402 (``force``) a listing that is not full contradicts the frame: the picture
        to delete may be one the listing left out, without a copy, so the delivery stops.
        """
        if len(entries) >= FRAME_ALBUM_LIMIT:
            return False
        if force:
            raise FrameFullError("the frame answered full but the album listing is not")
        return True

    async def _back_up(self, entries: list[AlbumEntry]) -> None:
        """Copy every album image into the library, verified by sha256.

        The frame sync does the copying (unpaced, since the listing must stay fresh) and
        saves its map after every entry.
        """
        try:
            await self.sync.import_entries(entries, strict=True)
        except DiskFullSyncError as err:
            raise DiskFullBackupError(str(err)) from err
        except FrameSyncError as err:
            raise BackupError(str(err)) from err
