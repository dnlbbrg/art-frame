"""Library store: images on disk, JSON sidecars, an index Store and albums.

The class is assembled from one module per concern (index and sidecars, files, frame copy turning,
uploads, albums, trash, queries); this one adds frame copies and starter pictures and edits records.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import replace
import hashlib
from typing import Any
import uuid

from homeassistant.util import dt as dt_util

from .const import DISK_RESERVE_BYTES, PROCESSING_VERSION
from .decode_gate import pixel_count, run_gated
from .library_absorb import LibraryAbsorb
from .library_albums import LibraryAlbums
from .library_errors import AlbumNotFoundError, DiskFullError, EditConflictError, LibraryError
from .library_hints import hints_from_bytes
from .library_io import decode
from .library_origins import with_origin
from .library_queries import LibraryQueries
from .library_trash import LibraryTrash
from .library_turn import LibraryTurn
from .library_upload import LibraryUpload
from .models import FrameOrigin, ImageCredit, LibraryImage

_EDITABLE = frozenset({"title", "description", "tags", "protected", "focal", "adjustments"})


class Library(
    LibraryTurn, LibraryUpload, LibraryAbsorb, LibraryAlbums, LibraryTrash, LibraryQueries
):
    """All images and albums, persisted below ``root``."""

    async def add(
        self,
        data: bytes,
        *,
        title: str | None,
        source: str,
        albums: list[str] | None = None,
        protected: bool = False,
        origin: FrameOrigin | None = None,
        credit: ImageCredit | None = None,
        original_name: str | None = None,
        frame_buffer: bytes | None = None,
        on_known: Callable[[LibraryImage], None] | None = None,
        on_new: Callable[[LibraryImage], None] | None = None,
    ) -> LibraryImage:
        """Add an image; the same bytes return the existing image with albums merged.

        ``on_known`` is called with the picture as it was before the merge when the bytes were
        already in the library and not in the trash (the upload answer says so). ``on_new`` is
        called with the picture this call stored, never for bytes that were known.

        A protected add of bytes held by an unprotected image turns that image into the
        protected copy with the caller's source, so a frame backup cannot be trashed later.
        Bytes a picture only knows from ``received_sha256`` (merged into it) claim nothing.
        ``origin`` records the frame the picture was found on (merged on the same bytes).
        ``original_name`` is the uploaded file name or the media path, kept for search.
        ``frame_buffer`` is the frame's raw download when ``data`` is that buffer turned
        upright: it stays beside the original so a later mounting change turns from the
        untouched pixels instead of re-encoding the copy again.
        """
        albums = albums or []
        async with self._lock:
            for album_id in albums:
                if album_id not in self._albums:
                    raise AlbumNotFoundError(f"Album {album_id} not found")
            sha = await self._hass.async_add_executor_job(lambda: hashlib.sha256(data).hexdigest())
            existing_id = self._by_sha.get(sha)
            if existing_id and protected and self._images[existing_id].sha256 != sha:
                # The frame sent bytes a merged keeper only knows as received: the keeper stands
                # for it and claims nothing. Without a protected copy behind it (the backup was
                # purged) the bytes become a new protected copy, which the next merge folds in.
                hit = self._images[existing_id]
                if hit.protected or self.backup_of(existing_id):
                    async with self._rollback(existing_id):
                        return await self._merge_existing(
                            existing_id, albums, source, False, origin
                        )
                existing_id = None
            if existing_id:
                before = self._images[existing_id]
                if on_known and not before.trashed_at:
                    on_known(before)
                async with self._rollback(existing_id):
                    return await self._merge_existing(
                        existing_id, albums, source, protected, origin
                    )
            free = await self._hass.async_add_executor_job(self.free_bytes)
            if free - len(data) < DISK_RESERVE_BYTES:
                raise DiskFullError(f"Only {free} bytes free, the library keeps a reserve")
            width, height, ext, thumb = await run_gated(self._hass, pixel_count(data), decode, data)
            color, light = await self._hass.async_add_executor_job(hints_from_bytes, thumb)
            image = LibraryImage(
                id=uuid.uuid4().hex,
                sha256=sha,
                title=title,
                description=None,
                albums=[],
                tags=[],
                source=source,
                protected=protected,
                width=width,
                height=height,
                focal=(0.5, 0.5),
                adjustments={},
                created_at=dt_util.utcnow(),
                avg_color=color,
                edge_light=light,
                origins=with_origin([], origin),
                credit=credit,
                original_name=original_name,
                render_version=PROCESSING_VERSION,
            )
            async with self._rollback(image.id):
                await self._hass.async_add_executor_job(
                    self._store_new, image, data, ext, thumb, frame_buffer
                )
                self._images[image.id] = image
                self._by_sha[sha] = image.id
                self._set_albums(image.id, albums)
                await self._persist(image.id)
        if on_new:
            on_new(self._images[image.id])
        await self.check_storage()
        return self._images[image.id]

    async def add_origin(self, image_id: str, origin: FrameOrigin) -> LibraryImage:
        """Record that an existing image was found on a frame (no new copy)."""
        async with self._lock:
            image = self._require(image_id)
            origins = with_origin(image.origins, origin)
            if origins != image.origins:
                async with self._rollback(image_id):
                    self._images[image_id] = replace(image, origins=origins)
                    await self._persist(image_id)
            return self._images[image_id]

    async def mark_origin_removed(
        self, image_id: str, device_id: str, album_id: int, *, removed: bool
    ) -> LibraryImage | None:
        """Mark (or clear) that an album entry left the frame; the copy itself stays.

        Returns the image when something changed, None otherwise.
        """
        async with self._lock:
            image = self._images.get(image_id)
            if image is None:
                return None
            stamp = dt_util.utcnow() if removed else None
            origins = [
                replace(o, removed_at=stamp)
                if o.device_id == device_id
                and o.album_id == album_id
                and (o.removed_at is not None) != removed
                else o
                for o in image.origins
            ]
            if origins == image.origins:
                return None
            async with self._rollback(image_id):
                self._images[image_id] = replace(image, origins=origins)
                await self._persist(image_id)
            return self._images[image_id]

    async def update(self, image_id: str, **fields: Any) -> LibraryImage:
        """Change title, description, tags, protected, focal or adjustments."""
        async with self._lock:
            image = self._require(image_id)
            if unknown := set(fields) - _EDITABLE:
                raise LibraryError(f"Cannot update {sorted(unknown)}")
            if "focal" in fields:
                fields["focal"] = tuple(fields["focal"])
            if "title" in fields:
                fields["title_auto"] = False  # a title a person typed is never rewritten
            async with self._rollback(image_id):
                self._images[image_id] = replace(image, **fields)
                await self._persist(image_id)
            return self._images[image_id]

    async def save_edit(
        self,
        image_id: str,
        recipe: dict[str, Any],
        base_rev: int | None,
        updated_by: str | None = None,
    ) -> LibraryImage:
        """Store a Bildstudio recipe; refuse when it changed since base_rev (None overwrites).

        `updated_by` is the Home Assistant user id, so a conflict can name who saved.
        """
        async with self._lock:
            image = self._require(image_id)
            rev = int((image.edit or {}).get("rev", 0))
            if base_rev is not None and base_rev != rev:
                raise EditConflictError(f"Recipe of {image_id} changed (rev {rev})")
            stored = {**recipe, "v": 2, "rev": rev + 1, "updated": dt_util.utcnow().isoformat()}
            stored.pop("updated_by", None)
            if updated_by:
                stored["updated_by"] = updated_by
            async with self._rollback(image_id):
                self._images[image_id] = replace(image, edit=stored)
                await self._persist(image_id)
            return self._images[image_id]

    async def clear_edit(self, image_id: str) -> LibraryImage:
        """Remove the recipe: the image is sent as the original again."""
        async with self._lock:
            image = self._require(image_id)
            async with self._rollback(image_id):
                self._images[image_id] = replace(image, edit=None)
                await self._persist(image_id)
            return self._images[image_id]
