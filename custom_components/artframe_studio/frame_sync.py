"""Copy every frame's pictures into the library as protected copies.

Two paths, both automatic and both read only towards the frame:

1. The picture each frame reports right now. Its bytes are already in memory
   (``FrameCoordinator.cached``), so this costs no request and no download.
2. Every entry of the frame's own album, only with the app connection. The listing is the
   one the coordinator already makes; each new entry is downloaded once from its presigned
   ``main_url``, paced and capped per day.

Nothing here sends a frame command, an upload or a delete: the class holds no OpenAPI
client at all.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Coroutine
from dataclasses import replace
from datetime import datetime, timedelta
import hashlib
import logging
import re
import time
from typing import TYPE_CHECKING, Any

from homeassistant.core import CALLBACK_TYPE, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .api.errors import ApiBudgetError, ApiUnavailableError
from .api.openapi import object_key
from .const import (
    DOMAIN,
    FRAME_IMPORT_SOURCE,
    FRAME_SYNC_PAUSE_SECONDS,
    FRAME_SYNC_RETRY_SECONDS,
)
from .coordinator import ALBUM_REFRESH_SECONDS, fetch_bytes
from .frame_dedupe import frame_copy_twin, kept_frame_copy, library_twin
from .frame_sync_pacer import SyncPacer, next_midnight
from .imaging import InvalidImageError, upright
from .library import DiskFullError, LibraryError
from .models import AlbumEntry, FrameOrigin, FrameSyncState, FrameSyncStatus, log_id, stored_dict
from .runtime import async_notify_changed, async_notify_library
from .storage import VersionedStore

if TYPE_CHECKING:
    from .coordinator import FrameCoordinator
    from .delivery import DeliveryQueue
    from .library import Library

_LOGGER = logging.getLogger(__name__)

# A running pass tells the panel about its progress at most this often.
PROGRESS_EVERY_SECONDS = 1.0
# An album entry counts as gone from the frame after this many listings without it.
MISSING_LISTINGS = 2


class FrameSyncError(Exception):
    """An album entry could not be copied into the library."""


class DiskFullSyncError(FrameSyncError):
    """The server is below its disk reserve, so the copy was refused."""


async def _pause(seconds: float) -> None:
    """Wait between background downloads (a module level hook so tests can skip it)."""
    await asyncio.sleep(seconds)


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class FrameSync:
    """Keeps a protected library copy of every picture on one frame."""

    def __init__(
        self,
        hass: HomeAssistant,
        coordinator: FrameCoordinator,
        library: Library,
        app: Any | None,
        pacer: SyncPacer | None = None,
        *,
        signed_out: bool = False,
    ) -> None:
        """Create the sync; ``async_load`` reads the map, ``async_start`` begins work.

        ``app`` is only used to know whether whole albums can be read at all; the sync
        never calls it, it reuses the listing the coordinator makes.
        """
        self._hass = hass
        self._coordinator = coordinator
        self._library = library
        self._app = app
        self._signed_out = signed_out
        self._pacer = pacer or SyncPacer(hass)
        # The frame's delivery queue, set by the queue, to link our own deliveries.
        self.queue: DeliveryQueue | None = None
        device_id = coordinator.frame.device_id
        self.device_id = device_id
        slug = re.sub(r"[^a-z0-9]+", "_", device_id.lower())
        self._store: Store[dict[str, Any]] = VersionedStore(
            hass, f"frame_sync_{slug}", atomic_writes=True
        )
        # album entry id -> {"image_id", "object_key", "missing", "missing_at"}
        self._entries: dict[int, dict[str, Any]] = {}
        # object key of a reported picture -> library image id
        self._current: dict[str, str] = {}
        self._synced_at: datetime | None = None
        self._loaded = False
        self._seen_current = False
        self._album_done = False
        self._failed = 0
        self._failed_at: datetime | None = None
        self._capped = False
        self._running = False
        self._done = 0
        self._total = 0
        self._pass_lock = asyncio.Lock()
        # One mounting pass at a time; the library lock keeps it apart from imports landing.
        self._follow_lock = asyncio.Lock()
        # True once copies kept before the mounting was noted were classified (see follow_mounting).
        self._mounting_repaired = False
        # Set once the start sequence finished: runs the copy merge after a pass that turned copies.
        self.after_turn: Callable[[], Coroutine[Any, Any, None]] | None = None
        self._seen_key: str | None = None
        self._seen_album: list[AlbumEntry] | None = None
        self._retry_unsub: CALLBACK_TYPE | None = None
        self._last_state: FrameSyncState | None = None
        self._last_progress = 0.0

    # ------------------------------------------------------------ persistence

    @property
    def pacer(self) -> SyncPacer:
        """The download pacer this frame shares with the others."""
        return self._pacer

    async def async_load(self) -> None:
        """Read the map once."""
        if self._loaded:
            return
        self._loaded = True
        await self._pacer.async_load()
        data = stored_dict(await self._store.async_load(), self._store.key)
        self._entries = {int(k): dict(v) for k, v in data.get("entries", {}).items()}
        self._current = {str(k): str(v) for k, v in data.get("current", {}).items()}
        synced = data.get("synced_at")
        self._synced_at = datetime.fromisoformat(synced) if synced else None
        self._mounting_repaired = bool(data.get("mounting_repaired"))

    async def adopt(self, imported: dict[str, str]) -> None:
        """Take over the album map the delivery queue kept before this sync existed."""
        added = False
        for album_id, image_id in imported.items():
            if int(album_id) not in self._entries:
                self._entries[int(album_id)] = {
                    "image_id": image_id,
                    "object_key": None,
                    "missing": 0,
                    "missing_at": None,
                }
                added = True
        if added:
            await self._save()

    async def _save(self) -> None:
        await self._store.async_save(
            {
                "entries": {str(k): v for k, v in self._entries.items()},
                "current": self._current,
                "synced_at": self._synced_at.isoformat() if self._synced_at else None,
                "mounting_repaired": self._mounting_repaired,
            }
        )

    # ---------------------------------------------------------------- start

    async def async_start(self) -> CALLBACK_TYPE:
        """Import what the frame shows now, then follow the coordinator. Returns the stop."""
        await self.async_load()
        self.schedule_follow_mounting()
        unsub = self._coordinator.async_add_listener(self._changed)
        self._changed()

        @callback
        def stop() -> None:
            unsub()
            if self._retry_unsub is not None:
                self._retry_unsub()
                self._retry_unsub = None

        return stop

    @callback
    def _changed(self) -> None:
        """Start the work a new reported picture or a new album listing calls for."""
        coordinator = self._coordinator
        if coordinator.data is not None and (
            coordinator.cached_key != self._seen_key or not self._seen_current
        ):
            self._seen_key = coordinator.cached_key
            self._hass.async_create_background_task(
                self.import_current(), f"{DOMAIN} frame sync current {self.device_id}"
            )
        album = coordinator.album
        if album is not None and album is not self._seen_album:
            self._seen_album = album
            self._hass.async_create_background_task(
                self.album_pass(album), f"{DOMAIN} frame sync album {self.device_id}"
            )
        self._notify()

    def schedule_follow_mounting(self) -> None:
        """Run ``follow_mounting`` in the background, so a slow or failing pass blocks nothing."""
        self._hass.async_create_background_task(
            self.follow_mounting(), f"{DOMAIN} frame sync mounting {self.device_id}"
        )

    async def follow_mounting(self) -> bool:
        """Turn this frame's untouched copies to the frame's mounting now. Never raises.

        Runs at start (a change made while Home Assistant was down), when the mounting changes
        and after an import landed under another mounting than the frame has now. Copies
        already upright for it are left alone, so calling it again does nothing. The first pass
        at a quarter turn mounting also records the mounting of copies kept before it was noted.
        A copy that turns into the bytes of another image moves into it. After a pass that
        turned copies ``after_turn`` runs in the background (the merge of look-alike copies).
        Returns False when a pass failed.
        """
        async with self._follow_lock:
            while True:
                mounting = self._coordinator.frame.mounting
                folded: dict[str, str] = {}
                try:
                    changed: list[str] = []
                    if not self._mounting_repaired and mounting in (90, 270):
                        changed = await self._library.record_legacy_mountings(
                            self.device_id, mounting
                        )
                        self._mounting_repaired = True
                        await self._save()
                    turned = await self._library.turn_frame_copies(self.device_id, mounting, folded)
                    for old, kept in folded.items():
                        await self.repoint(old, kept)
                except Exception:
                    _LOGGER.exception("Could not follow the mounting of %s", log_id(self.device_id))
                    return False
                kept_ids = [i for i in turned if i not in folded]
                async_notify_library(self._hass, "upsert", [*changed, *kept_ids, *folded.values()])
                async_notify_library(self._hass, "trashed", list(folded))
                if turned and self.after_turn is not None:
                    self._hass.async_create_background_task(
                        self.after_turn(), f"{DOMAIN} frame sync merge {self.device_id}"
                    )
                if self._coordinator.frame.mounting == mounting:
                    return True

    # ------------------------------------------------------------------ path 1

    def _exists(self, image_id: str | None, *, protected: bool = False) -> bool:
        if image_id is None:
            return False
        try:
            image = self._library.image(image_id)
        except LibraryError:
            return False
        return image.protected or not protected

    async def import_current(self) -> None:
        """Keep a copy of the picture the frame reports, from the bytes already in memory."""
        coordinator = self._coordinator
        if coordinator.data is not None:
            self._seen_current = True
        cached, key = coordinator.cached, coordinator.cached_key
        if cached is None or key is None or self._exists(self._current.get(key)):
            self._notify()
            return
        origin = FrameOrigin(self.device_id, None, key, dt_util.utcnow())
        try:
            image_id = await self._store_picture(cached, None, origin, link=True)
        except (LibraryError, InvalidImageError, OSError) as err:
            _LOGGER.warning("Could not keep the picture of %s: %s", log_id(self.device_id), err)
            self._fail()
            return
        self._current[key] = image_id
        await self._save()
        async_notify_library(self._hass, "upsert", [image_id])
        self._notify()

    async def _store_picture(
        self,
        raw: bytes,
        title: str | None,
        origin: FrameOrigin,
        *,
        link: bool,
        strict: bool = False,
    ) -> str:
        """Link a library picture or the one frame copy it shows, else store an upright copy.

        A delivery comes first; a frame copy must be protected when ``strict``.

        Returns the library image id. Raises FrameSyncError when the stored bytes do not
        match the checksum the library recorded.
        """
        mounting = self._coordinator.frame.mounting
        origin = replace(origin, mounting=mounting)
        stored = await self._hass.async_add_executor_job(upright, raw, mounting)
        try:
            return await self._land_picture(raw, stored, title, origin, link=link, strict=strict)
        finally:
            # The mounting may have changed while this copy was prepared: turn it like the rest.
            if self._coordinator.frame.mounting != mounting:
                self.schedule_follow_mounting()

    async def _land_picture(
        self,
        raw: bytes,
        stored: bytes,
        title: str | None,
        origin: FrameOrigin,
        *,
        link: bool,
        strict: bool,
    ) -> str:
        mounting = origin.mounting
        if link:
            twin = await self.queue.delivered_image_for(stored) if self.queue else None
            twin = twin or await library_twin(self._hass, self._library, stored)
            if twin is not None:
                await self._library.add_origin(twin, origin)
                return twin
        twin = await frame_copy_twin(self._hass, self._library, stored, protected=strict)
        if twin is not None:
            await self._library.add_origin(twin, origin)
            return twin
        image = await self._library.add(
            stored,
            title=title,
            source=FRAME_IMPORT_SOURCE,
            protected=True,
            origin=origin,
            frame_buffer=raw if mounting else None,
        )
        # The checksum covers the bytes actually stored (the upright copy), not the download.
        digest = await self._hass.async_add_executor_job(_sha256, stored)
        if digest != image.sha256:
            raise FrameSyncError(f"checksum mismatch for album image {origin.album_id}")
        return image.id

    # ------------------------------------------------------------------ path 2

    def has_entry(self, album_id: int, *, protected: bool = False) -> bool:
        """Return True when the album entry has a copy in the library.

        ``protected`` asks for a copy that cannot be trashed: only such a copy may stand in
        for a picture that is about to be deleted from the frame. A linked delivery is the
        owner's own library image and stays trashable.
        """
        image_id = (self._entries.get(album_id) or {}).get("image_id")
        return self._exists(image_id, protected=protected)

    def library_copy(self, album_id: int) -> tuple[str, bool] | None:
        """Return the library copy of an album entry and whether it lies in the trash.

        The trash only takes the copy out of the library: the picture stays on the frame
        until it is deleted there, so the album still lists it.
        """
        image_id = (self._entries.get(album_id) or {}).get("image_id")
        if image_id is None:
            return None
        try:
            image = self._library.image(image_id)
        except LibraryError:
            return None
        return image.id, image.trashed_at is not None

    async def album_pass(self, album: list[AlbumEntry]) -> None:
        """Note entries that left the album, then copy the new ones (paced, in background)."""
        async with self._pass_lock:
            await self._mark_missing(album)
            self._failed = 0
            try:
                await self.import_entries(album, strict=False)
            finally:
                self._album_done = True
                self._notify(force=True)

    async def _mark_missing(self, album: list[AlbumEntry]) -> None:
        listed = {e.album_id for e in album}
        now = dt_util.utcnow()
        changed: list[str] = []
        for album_id, record in self._entries.items():
            image_id = record["image_id"]
            if album_id in listed:
                if record.get("missing"):
                    record["missing"], record["missing_at"] = 0, None
                    if await self._library.mark_origin_removed(
                        image_id, self.device_id, album_id, removed=False
                    ):
                        changed.append(image_id)
                continue
            first = record.get("missing_at")
            since = datetime.fromisoformat(first) if first else now
            if not first:
                record["missing_at"] = now.isoformat()
            if record.get("missing", 0) >= MISSING_LISTINGS:
                continue
            # A second listing counts only once a whole refresh interval has passed, so
            # one empty or partial reply marks nothing.
            if record.get("missing", 0) == 0 or now - since >= timedelta(
                seconds=ALBUM_REFRESH_SECONDS
            ):
                record["missing"] = record.get("missing", 0) + 1
            if record["missing"] >= MISSING_LISTINGS and await self._library.mark_origin_removed(
                image_id, self.device_id, album_id, removed=True
            ):
                changed.append(image_id)
        await self._save()
        async_notify_library(self._hass, "upsert", changed)

    async def import_entries(self, entries: list[AlbumEntry], *, strict: bool) -> None:
        """Copy every album entry that has no library copy yet.

        ``strict`` is the backup right before something is deleted: it raises
        FrameSyncError on the first failure, is never paced or capped and accepts only
        protected copies (a linked delivery gets its own copy then). Background
        passes (not strict) record failures, wait between downloads and stop at the cap.
        """
        todo = [e for e in entries if not self.has_entry(e.album_id, protected=strict)]
        if not strict:
            self._running, self._done, self._total = bool(todo), 0, len(todo)
            self._capped = False
            self._notify(force=True)
        try:
            for entry in todo:
                if not strict and self._pacer.exhausted():
                    self._capped = True
                    return
                try:
                    await self._import_entry(entry, strict=strict)
                except FrameSyncError:
                    if strict:
                        raise
                    self._fail()
                if not strict:
                    self._done += 1
                    self._notify()
            if not strict and not self._failed:
                self._synced_at = dt_util.utcnow()
                await self._save()
        finally:
            if not strict:
                self._running = False
                self._notify(force=True)

    async def _import_entry(self, entry: AlbumEntry, *, strict: bool) -> None:
        key = object_key(entry.main_url)
        origin = FrameOrigin(self.device_id, entry.album_id, key, dt_util.utcnow())
        linked = self._current.get(key)
        if self._exists(linked, protected=strict):
            assert linked is not None
            # The entry shows the copy as it is stored, so it carries the mounting that copy has.
            kept = (
                o.mounting
                for o in self._library.image(linked).origins
                if o.device_id == self.device_id
            )
            origin = replace(origin, mounting=next((m for m in kept if m is not None), None))
            await self._library.add_origin(linked, origin)
            await self._record(entry.album_id, linked, key)
            return
        data = await self._download(entry, strict=strict)
        try:
            # Before a delete only a protected copy counts, so a delivery is not linked then.
            image_id = await self._store_picture(
                data, entry.title, origin, link=entry.created_by_api and not strict, strict=strict
            )
        except DiskFullError as err:
            raise DiskFullSyncError(f"no room for album image {entry.album_id}") from err
        except (LibraryError, InvalidImageError, OSError) as err:
            raise FrameSyncError(f"could not store album image {entry.album_id}") from err
        await self._record(entry.album_id, image_id, key)

    async def _download(self, entry: AlbumEntry, *, strict: bool) -> bytes:
        try:
            if strict:
                # The backup before an eviction must stay inside the album freshness window.
                self._pacer.count()
                return await fetch_bytes(self._hass, entry.main_url)
            async with self._pacer.lock:
                self._pacer.count()
                try:
                    return await fetch_bytes(self._hass, entry.main_url)
                finally:
                    await _pause(FRAME_SYNC_PAUSE_SECONDS)
        except ApiUnavailableError as err:
            raise FrameSyncError(f"could not download album image {entry.album_id}") from err

    async def repoint(self, old: str, new: str) -> None:
        """Point the album entries and reported pictures kept as ``old`` at ``new``."""
        for record in self._entries.values():
            record["image_id"] = new if record["image_id"] == old else record["image_id"]
        self._current = {k: new if v == old else v for k, v in self._current.items()}
        await self._save()

    async def _record(self, album_id: int, image_id: str, key: str) -> None:
        """Remember the entry and save at once, so a restart only fetches what is missing."""
        self._entries[album_id] = {
            "image_id": image_id,
            "object_key": key,
            "missing": 0,
            "missing_at": None,
        }
        await self._save()
        async_notify_library(self._hass, "upsert", [image_id])

    # ------------------------------------------------------------------ failure

    def _fail(self) -> None:
        self._failed += 1
        self._failed_at = dt_util.utcnow()
        if self._retry_unsub is None:
            self._retry_unsub = async_call_later(
                self._hass, FRAME_SYNC_RETRY_SECONDS, self._retry_due
            )
        self._notify(force=True)

    async def _retry_due(self, _now: datetime) -> None:
        self._retry_unsub = None
        await self.retry()

    async def retry(self) -> None:
        """Clear a failure (and a cap from an earlier day), then run a pass again."""
        if self._retry_unsub is not None:
            self._retry_unsub()
            self._retry_unsub = None
        self._failed = 0
        if self._capped and not self._pacer.exhausted():
            self._capped = False
        await self.import_current()
        album = self._coordinator.album
        if album is not None:
            await self.album_pass(album)
        self._notify(force=True)

    # ------------------------------------------------------------------ status

    def _share_used_up(self) -> bool:
        coordinator = self._coordinator
        if coordinator.last_update_success:
            return False
        return isinstance(getattr(coordinator.last_exception, "__cause__", None), ApiBudgetError)

    def _state(self) -> FrameSyncState:
        if self._failed:
            return "failed"
        if self._capped or self._share_used_up():
            return "budget"
        if self._running:
            return "syncing"
        if not self._seen_current:
            return "waiting"
        if self._app is None:
            return "signed_out" if self._signed_out else "current_only"
        if not self._album_done:
            return "waiting"
        return "done"

    def status(self) -> FrameSyncStatus:
        """Return where this frame's copying stands."""
        state = self._state()
        retry_at = None
        if state == "failed" and self._failed_at is not None:
            retry_at = self._failed_at + timedelta(seconds=FRAME_SYNC_RETRY_SECONDS)
        elif state == "budget":
            retry_at = next_midnight()
        images = {r["image_id"] for r in self._entries.values()} | set(self._current.values())
        removed = sum(1 for r in self._entries.values() if r.get("missing", 0) >= MISSING_LISTINGS)
        return FrameSyncStatus(
            state=state,
            done=self._done,
            total=self._total,
            imported=sum(1 for i in images if kept_frame_copy(self._library, i)),
            removed=removed,
            failed=self._failed,
            synced_at=self._synced_at,
            retry_at=retry_at,
        )

    def image_for_key(self, key: str | None) -> str | None:
        """Return the library copy of a reported picture, if there is one."""
        if key is None:
            return None
        image_id = self._current.get(key)
        return image_id if self._exists(image_id) else None

    def _notify(self, *, force: bool = False) -> None:
        """Tell the panel: every state change at once, progress at most once a second."""
        state = self._state()
        now = time.monotonic()
        if (
            not force
            and state == self._last_state
            and now - self._last_progress < (PROGRESS_EVERY_SECONDS)
        ):
            return
        self._last_state = state
        self._last_progress = now
        async_notify_changed(self._hass, "frame_sync", {"device_id": self.device_id})
