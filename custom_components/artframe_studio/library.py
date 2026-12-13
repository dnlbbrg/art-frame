"""Library store: images on disk, JSON sidecars, an index Store and albums."""

from __future__ import annotations

import asyncio
import builtins
from collections.abc import Mapping
from dataclasses import replace
from datetime import timedelta
import hashlib
import io
import json
import logging
import os
from pathlib import Path
import shutil
from typing import Any, Literal
import uuid

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from PIL import Image, ImageOps

from .const import (
    BACKUP_WARN_BYTES,
    DISK_RESERVE_BYTES,
    FRAME_IMPORT_SOURCE,
    STORAGE_WARN_FREE_BYTES,
    TRASH_RETENTION_DAYS,
)
from .decode_gate import run_gated
from .library_hints import hints_from_bytes
from .library_text import _name_words, date_labels, fold
from .models import Album, FrameInfo, FrameOrigin, ImageCredit, LibraryImage, stored_dict
from .storage import VersionedStore

_LOGGER = logging.getLogger(__name__)

ALBUMS_SIDECAR = "albums.json"
INDEX_KEY = "artframe_studio.library_index"
BUFFER_NAME = "buffer.bin"
THUMB_EDGE = 480
DISPLAY_EDGE = 1200
_EDITABLE = frozenset({"title", "description", "tags", "protected", "focal", "adjustments"})
# MPO is how Pillow opens many smartphone JPEGs; the file is a JPEG and is served as one.
_EXTENSIONS = {
    "JPEG": "jpg",
    "MPO": "jpg",
    "PNG": "png",
    "WEBP": "webp",
    "GIF": "gif",
    "BMP": "bmp",
}
# What the panel shows for a picture without a title (common.untitled in de.json and en.json).
UNTITLED_LABELS = ("Bild ohne Titel", "Untitled image")


class LibraryError(HomeAssistantError):
    """A library operation was refused or the image does not exist."""


class DiskFullError(LibraryError):
    """Storing the image would leave less than DISK_RESERVE_BYTES free on the server."""


class EditConflictError(LibraryError):
    """Someone saved the image's recipe since the editor loaded it."""


def _write_atomic(path: Path, data: bytes) -> None:
    """Write data to path via a temp file, fsync and rename."""
    tmp = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        with tmp.open("wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _decode(data: bytes) -> tuple[int, int, str, bytes]:
    """Return width, height (as displayed), file extension and a WebP thumbnail."""
    try:
        with Image.open(io.BytesIO(data)) as raw:
            fmt = raw.format or ""
            image = ImageOps.exif_transpose(raw)
            width, height = image.size
            thumb = image.convert("RGB")
            thumb.thumbnail((THUMB_EDGE, THUMB_EDGE))
            out = io.BytesIO()
            thumb.save(out, "WEBP", quality=80)
    except (OSError, ValueError, Image.DecompressionBombError) as err:
        raise LibraryError("File is not a readable image") from err
    return width, height, _EXTENSIONS.get(fmt, fmt.lower() or "bin"), out.getvalue()


def _with_origin(origins: list[FrameOrigin], origin: FrameOrigin | None) -> list[FrameOrigin]:
    """Return origins plus origin, one per album entry or reported picture of a frame."""
    if origin is None or any(o.same_place(origin) for o in origins):
        return origins
    return [*origins, origin]


def _edited(image: LibraryImage) -> bool:
    """Return True when the picture was edited, adjusted or re-centred."""
    return bool(image.edit is not None or image.adjustments or tuple(image.focal) != (0.5, 0.5))


def _write_turned_caches(folder: Path, thumb: bytes) -> None:
    """Write the new thumbnail and drop the display and variant files made from the old pixels."""
    _write_atomic(folder / "thumb.webp", thumb)
    (folder / "display.webp").unlink(missing_ok=True)
    for stale in (folder / "variants").glob("*.jpg"):
        stale.unlink()


def _turn_from(image: LibraryImage, device_id: str, mounting: int) -> int | None:
    """Return the mounting an untouched frame copy was turned with when it must follow ``mounting``.

    None when the copy stays as it is: not a frame import, edited, adjusted, off centre, also
    on another frame, of unknown mounting (never recorded) or already upright for it.
    """
    recorded = {o.mounting for o in image.origins if o.device_id == device_id}
    if (
        image.source != FRAME_IMPORT_SOURCE
        or not image.origins
        or any(o.device_id != device_id for o in image.origins)
        or len(recorded) != 1
        or None in recorded
        or _edited(image)
    ):
        return None
    (current,) = recorded
    return current if current is not None and current != mounting else None


def _sort_key(image: LibraryImage) -> str:
    return f"{image.created_at.isoformat()}|{image.id}"


class Library:
    """All images and albums, persisted below ``root``."""

    def __init__(self, hass: HomeAssistant, root: Path) -> None:
        """Create the library; call ``load`` before use."""
        self._hass = hass
        self._root = root
        self._store: Store[dict[str, Any]] = VersionedStore(
            hass, "library_index", key=INDEX_KEY, atomic_writes=True
        )
        self._images: dict[str, LibraryImage] = {}
        self._by_sha: dict[str, str] = {}
        self._albums: dict[str, Album] = {}
        self._pins: dict[str, set[str]] = {}
        self._lock = asyncio.Lock()
        # True once the starter pictures were offered (starter.py); persisted in the index.
        self._seeded = False

    # ------------------------------------------------------------ persistence

    def _dir(self, image_id: str) -> Path:
        return self._root / image_id[:2] / image_id

    def variants_dir(self, image_id: str) -> Path:
        """Return the folder of one image's cached frame variants (what frames were sent)."""
        return self._dir(image_id) / "variants"

    def _read_sidecars(self) -> list[LibraryImage]:
        """Scan the whole tree; remove directories that never got a sidecar."""
        images = []
        for folder in sorted(self._root.glob("??/*")):
            path = folder / "meta.json"
            if folder.is_dir() and not path.exists():
                _LOGGER.warning("Removing incomplete image directory %s", folder)
                shutil.rmtree(folder, ignore_errors=True)
                continue
            try:
                images.append(LibraryImage.from_dict(json.loads(path.read_text())))
            except (OSError, ValueError, TypeError, KeyError) as err:
                _LOGGER.warning("Skipping unreadable sidecar %s: %s", path, err)
        return images

    def _read_album_sidecar(self) -> dict[str, Album]:
        try:
            raw = json.loads((self._root / ALBUMS_SIDECAR).read_text())
            return {a["id"]: Album.from_dict(a) for a in raw}
        except OSError, ValueError, TypeError, KeyError:
            return {}

    def _write_album_sidecar(self, albums: list[dict[str, Any]]) -> None:
        self._root.mkdir(parents=True, exist_ok=True)
        _write_atomic(self._root / ALBUMS_SIDECAR, json.dumps(albums).encode())

    def _write_sidecar(self, image: LibraryImage) -> None:
        _write_atomic(self._dir(image.id) / "meta.json", json.dumps(image.to_dict()).encode())

    async def _save_index(self) -> None:
        albums = [a.to_dict() for a in self._albums.values()]
        await self._hass.async_add_executor_job(self._write_album_sidecar, albums)
        await self._store.async_save(
            {
                "images": {
                    i.id: {
                        "sha256": i.sha256,
                        "created": i.created_at.isoformat(),
                        "albums": i.albums,
                    }
                    for i in self._images.values()
                },
                "albums": albums,
                "seeded": self._seeded,
            }
        )

    async def load(self) -> None:
        """Load the index, then reconcile it with the sidecars found on disk.

        Sidecars are the truth for images and album membership, so orphan
        directories are adopted and a lost index is rebuilt (album names come
        from albums.json).
        """
        index = stored_dict(await self._store.async_load(), self._store.key)
        images = await self._hass.async_add_executor_job(self._read_sidecars)
        known = await self._hass.async_add_executor_job(self._read_album_sidecar)
        self._images = {i.id: i for i in images}
        self._by_sha = {i.sha256: i.id for i in images}
        self._albums = {a["id"]: Album.from_dict(a) for a in (index or {}).get("albums", [])}
        self._seeded = bool((index or {}).get("seeded", False))
        orphans = bool(images) and (
            not index or any(i.id not in index.get("images", {}) for i in images)
        )
        for album_id, album in list(self._albums.items()):
            members = [i for i in album.image_ids if i in self._images]
            self._albums[album_id] = replace(album, image_ids=members)
        for image in sorted(images, key=lambda i: i.created_at):
            for album_id in image.albums:
                entry = self._albums.get(album_id)
                if entry is None:
                    saved = known.get(album_id)
                    entry = (
                        replace(saved, image_ids=[])
                        if saved
                        else Album(album_id, album_id, None, [], image.created_at)
                    )
                if image.id not in entry.image_ids:
                    entry = replace(entry, image_ids=[*entry.image_ids, image.id])
                self._albums[album_id] = entry
        self._refresh_covers()
        if orphans:
            await self._save_index()
        await self._fill_hints()
        await self.check_storage()

    async def _fill_hints(self) -> None:
        """Give images from before the display hints their colour and edge flag."""
        missing = [i for i in self._images.values() if i.avg_color is None]
        if not missing:
            return

        def compute() -> list[LibraryImage]:
            done = []
            for image in missing:
                try:
                    data = (self._dir(image.id) / "thumb.webp").read_bytes()
                except OSError:
                    continue
                color, light = hints_from_bytes(data)
                updated = replace(image, avg_color=color, edge_light=light)
                self._write_sidecar(updated)
                done.append(updated)
            return done

        for image in await self._hass.async_add_executor_job(compute):
            self._images[image.id] = image

    @property
    def seeded(self) -> bool:
        """Return True once the starter pictures were offered to this library."""
        return self._seeded

    @property
    def empty(self) -> bool:
        """Return True while the library holds no image at all (the trash counts)."""
        return not self._images

    async def mark_seeded(self) -> None:
        """Persist that the starter pictures were offered, so they never come back."""
        async with self._lock:
            self._seeded = True
            await self._save_index()

    def _refresh_covers(self) -> None:
        for album_id, album in list(self._albums.items()):
            cover = album.cover_image_id
            if cover not in album.image_ids:
                cover = album.image_ids[0] if album.image_ids else None
            self._albums[album_id] = replace(album, cover_image_id=cover)

    # ----------------------------------------------------------------- images

    def _require(self, image_id: str) -> LibraryImage:
        try:
            return self._images[image_id]
        except KeyError:
            raise LibraryError(f"Image {image_id} not found") from None

    def image(self, image_id: str) -> LibraryImage:
        """Return one image or raise LibraryError (sync, for building wire records)."""
        return self._require(image_id)

    async def get(self, image_id: str) -> LibraryImage:
        """Return one image or raise LibraryError."""
        return self._require(image_id)

    async def live_images(self) -> builtins.list[LibraryImage]:
        """Return every picture that is not in the trash, oldest first (then by id)."""
        return sorted(
            (i for i in self._images.values() if i.trashed_at is None),
            key=lambda i: (i.created_at, i.id),
        )

    def _store_new(
        self, image: LibraryImage, data: bytes, ext: str, thumb: bytes, buffer: bytes | None
    ) -> None:
        folder = self._dir(image.id)
        folder.mkdir(parents=True, exist_ok=False)
        try:
            (folder / "variants").mkdir()
            if buffer is not None:
                _write_atomic(folder / BUFFER_NAME, buffer)
            _write_atomic(folder / f"original.{ext}", data)
            _write_atomic(folder / "thumb.webp", thumb)
            self._write_sidecar(image)
        except BaseException:
            shutil.rmtree(folder, ignore_errors=True)
            raise

    def _set_albums(self, image_id: str, album_ids: list[str]) -> None:
        """Make album membership of one image exactly album_ids."""
        for album_id, album in list(self._albums.items()):
            if album_id in album_ids:
                if image_id in album.image_ids:
                    continue  # stays: keep its place in the album order (D:134)
                members = [*album.image_ids, image_id]
            else:
                members = [i for i in album.image_ids if i != image_id]
            self._albums[album_id] = replace(album, image_ids=members)
        self._images[image_id] = replace(self._images[image_id], albums=list(album_ids))
        self._refresh_covers()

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
    ) -> LibraryImage:
        """Add an image; the same bytes return the existing image with albums merged.

        A protected add of bytes held by an unprotected image turns that image into the
        protected copy with the caller's source, so a frame backup cannot be trashed later.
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
                    raise LibraryError(f"Album {album_id} not found")
            sha = await self._hass.async_add_executor_job(lambda: hashlib.sha256(data).hexdigest())
            existing_id = self._by_sha.get(sha)
            if existing_id:
                return await self._merge_existing(existing_id, albums, source, protected, origin)
            free = await self._hass.async_add_executor_job(self.free_bytes)
            if free - len(data) < DISK_RESERVE_BYTES:
                raise DiskFullError(f"Only {free} bytes free, the library keeps a reserve")
            width, height, ext, thumb = await self._hass.async_add_executor_job(_decode, data)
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
                origins=_with_origin([], origin),
                credit=credit,
                original_name=original_name,
            )
            await self._hass.async_add_executor_job(
                self._store_new, image, data, ext, thumb, frame_buffer
            )
            self._images[image.id] = image
            self._by_sha[sha] = image.id
            self._set_albums(image.id, albums)
            await self._persist(image.id)
        await self.check_storage()
        return self._images[image.id]

    async def _merge_existing(
        self,
        image_id: str,
        albums: list[str],
        source: str,
        protected: bool,
        origin: FrameOrigin | None,
    ) -> LibraryImage:
        image = self._images[image_id]
        merged = [*image.albums, *(a for a in albums if a not in image.albums)]
        claim = protected and not image.protected
        origins = _with_origin(image.origins, origin)
        if merged != image.albums or image.trashed_at or claim or origins != image.origins:
            self._set_albums(image_id, merged)
            self._images[image_id] = replace(
                self._images[image_id], trashed_at=None, origins=origins
            )
            if claim:
                self._images[image_id] = replace(
                    self._images[image_id], protected=True, source=source
                )
            await self._persist(image_id)
        return self._images[image_id]

    async def add_origin(self, image_id: str, origin: FrameOrigin) -> LibraryImage:
        """Record that an existing image was found on a frame (no new copy)."""
        async with self._lock:
            image = self._require(image_id)
            origins = _with_origin(image.origins, origin)
            if origins != image.origins:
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
            self._images[image_id] = replace(image, origins=origins)
            await self._persist(image_id)
            return self._images[image_id]

    async def turn_frame_copies(
        self, device_id: str, mounting: int, folded: dict[str, str] | None = None
    ) -> builtins.list[str]:
        """Turn the untouched frame copies of one frame upright for ``mounting``.

        A copy qualifies when it is a frame import with no edit, adjustments or focal change
        and every origin is on this frame with the same recorded mounting (see ``_turn_from``).
        Asking again for the same mounting turns nothing. A copy that fails (missing or
        undecodable original) is logged and skipped; every other copy is still turned and its
        sidecar written right after its files. A copy that turns into the bytes of another live
        image is that image: it moves into it (origins, albums) and goes to the trash, and
        ``folded`` (when given) gets ``{trashed id: kept id}`` so the caller can repoint its
        links. Returns the ids that changed.
        """
        from .imaging import InvalidImageError  # noqa: PLC0415

        turned: builtins.list[str] = []
        async with self._lock:
            for image in builtins.list(self._images.values()):
                current = _turn_from(image, device_id, mounting)
                if current is None:
                    continue
                try:
                    kept = await self._turn_original(image, current, mounting)
                except (LibraryError, InvalidImageError, OSError) as err:
                    _LOGGER.warning("Could not turn frame copy %s: %s", image.id, err)
                    continue
                if kept is not None:
                    turned.append(image.id)
                    if kept != image.id and folded is not None:
                        folded[image.id] = kept
        return turned

    async def record_legacy_mountings(self, device_id: str, mounting: int) -> builtins.list[str]:
        """Record the mounting of frame copies kept before it was noted, where the shape proves it.

        The frame's raw buffer is portrait. A copy of this frame whose sides equal it was
        stored with mounting 0, one with swapped sides with a quarter turn mounting. Only a
        frame hanging at 90 or 270 now can tell the two apart, so only then are copies recorded
        (0 for a portrait one, the current mounting for a landscape one); anything else stays
        unknown and is never turned. Returns the ids that changed.

        shortcut: a portrait copy is taken as stored at 0 although 180 gives the same shape
        (the frame hung at 180 before, only the button sets it), a landscape one as stored at
        the current mounting although the other quarter turn gives the same shape. Upgrade
        when the mounting history is kept.
        """
        changed: builtins.list[str] = []
        if mounting not in (90, 270):
            return changed
        async with self._lock:
            for image in builtins.list(self._images.values()):
                mine = [o for o in image.origins if o.device_id == device_id]
                if (
                    image.source != FRAME_IMPORT_SOURCE
                    or not mine
                    or len(mine) != len(image.origins)
                    or any(o.mounting is not None for o in mine)
                    or _edited(image)  # never turned, so nothing to record
                ):
                    continue
                known = 0 if image.width < image.height else mounting
                origins = [replace(o, mounting=known) for o in image.origins]
                self._images[image.id] = replace(image, origins=origins)
                await self._persist(image.id)
                changed.append(image.id)
        return changed

    async def _turn_original(self, image: LibraryImage, current: int, mounting: int) -> str | None:
        """Re-render the copy for ``mounting`` from the frame's raw buffer.

        Returns the id the picture lives in now (the copy, or the image it turned into the bytes
        of) and None when skipped. The buffer file is the raw download. A copy stored at
        mounting 0 is that buffer itself, one from before the buffer was kept gets it back by
        turning the copy against its mounting (one extra re-encode, once). The new copy is
        ``upright(buffer, mounting)``, byte for byte what importing the same frame picture under
        that mounting stores, so the checksum dedupe still finds it and changing back loses
        nothing.

        Write order: the buffer is on disk before any file changes and stays until the sidecar
        with the new mounting is persisted. Every earlier failure (a file write, the sidecar)
        leaves the old mounting recorded next to the raw buffer, so the next pass turns again
        from the same pixels to the same bytes.
        """
        from .imaging import upright  # noqa: PLC0415

        folder = self._dir(image.id)

        def prepare() -> tuple[bytes, bytes, str, int, int, str, bytes, str, bool]:
            try:
                buffer = (folder / BUFFER_NAME).read_bytes()
            except FileNotFoundError:
                stored = self._read_original(image.id)
                buffer = stored if current == 0 else upright(stored, (360 - current) % 360)
            data = upright(buffer, mounting)
            width, height, ext, thumb = _decode(data)
            color, light = hints_from_bytes(thumb)
            sha = hashlib.sha256(data).hexdigest()
            return buffer, data, sha, width, height, ext, thumb, color, light

        (
            buffer,
            data,
            sha,
            width,
            height,
            ext,
            thumb,
            color,
            light,
        ) = await self._hass.async_add_executor_job(prepare)
        other = self._by_sha.get(sha, image.id)
        if other != image.id:
            if await self._fold(image, other, mounting):
                return other
            _LOGGER.warning("Turned frame copy %s equals another image, left as it is", image.id)
            return None

        def write() -> None:
            old = self._original_path(image.id)
            if mounting % 360 or not (folder / BUFFER_NAME).exists():
                _write_atomic(folder / BUFFER_NAME, buffer)
            _write_atomic(folder / f"original.{ext}", data)
            if old.name != f"original.{ext}":
                old.unlink()
            _write_turned_caches(folder, thumb)

        await self._hass.async_add_executor_job(write)
        self._by_sha.pop(image.sha256, None)
        self._by_sha[sha] = image.id
        self._images[image.id] = replace(
            image,
            sha256=sha,
            width=width,
            height=height,
            avg_color=color,
            edge_light=light,
            origins=[replace(o, mounting=mounting) for o in image.origins],
        )
        await self._persist_turn(image, sha, folder, upright_now=not mounting % 360)
        return image.id

    async def _persist_turn(
        self, before: LibraryImage, sha: str, folder: Path, *, upright_now: bool
    ) -> None:
        """Write the sidecar of a turned copy, then (only then) drop the upright one's buffer."""
        try:
            await self._persist(before.id)
        except BaseException:
            # The files are new but the record is not: hand the old record back so the next
            # pass (the buffer is still there) turns again and writes it.
            self._images[before.id] = before
            self._by_sha.pop(sha, None)
            self._by_sha[before.sha256] = before.id
            raise
        if upright_now:
            # An upright copy is its own buffer; dropped only now that the record says so.
            try:
                await self._hass.async_add_executor_job(
                    lambda: (folder / BUFFER_NAME).unlink(missing_ok=True)
                )
            except OSError as err:
                _LOGGER.debug("Kept the buffer of %s: %s", before.id, err)

    async def _fold(self, image: LibraryImage, other_id: str, mounting: int) -> bool:
        """Move a copy that turned into the bytes of a live image into it, then trash the copy.

        False (nothing changed) when the other image is in the trash or a delivery holds the copy.
        """
        other = self._images[other_id]
        if other.trashed_at is not None or self._pins.get(image.id):
            return False
        origins = other.origins
        for origin in image.origins:
            origins = _with_origin(origins, replace(origin, mounting=mounting))
        albums = [*other.albums, *(a for a in image.albums if a not in other.albums)]
        self._set_albums(other_id, albums)
        merged = replace(
            self._images[other_id],
            origins=origins,
            title=other.title if other.title is not None else image.title,
            description=other.description if other.description is not None else image.description,
        )
        if image.protected and not other.protected:
            merged = replace(merged, protected=True, source=image.source)
        self._images[other_id] = merged
        self._images[image.id] = replace(image, trashed_at=dt_util.utcnow())
        await self._persist(other_id, image.id)
        return True

    async def _persist(self, *image_ids: str) -> None:
        def write() -> None:
            for image_id in image_ids:
                if image_id in self._images:
                    self._write_sidecar(self._images[image_id])

        await self._hass.async_add_executor_job(write)
        await self._save_index()

    def _search_text(self, image: LibraryImage, frame_names: Mapping[str, str]) -> str:
        """Return, folded, everything the panel shows or the user typed about an image.

        That is the title (an untitled image reads as the panel's untitled label and its day),
        the original file name, description, tags, album names, the credit line in both panel
        languages and the names of the frames the picture was found on.
        """
        title = image.title or "\n".join([*UNTITLED_LABELS, *date_labels(image.created_at)])
        rest = [title, image.description or "", *image.tags]
        if image.original_name:
            rest.append(_name_words(image.original_name))
        rest += [self._albums[a].name for a in image.albums if a in self._albums]
        if credit := image.credit:
            rest += [
                f"Foto: {credit.name} auf {credit.site}",
                f"Photo: {credit.name} on {credit.site}",
            ]
        rest += [frame_names[o.device_id] for o in image.origins if o.device_id in frame_names]
        return fold("\n".join(rest))

    def _matching(
        self,
        album: str | None,
        query: str | None,
        view: Literal["all", "imports", "trash"],
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> builtins.list[LibraryImage]:
        terms = fold(query).split() if query else []
        rows = sorted(
            (
                i
                for i in self._images.values()
                if (i.trashed_at is not None) == (view == "trash")
                # "Von Rahmen" holds the pictures only a frame has; a matched original is not one.
                and (view != "imports" or i.source == FRAME_IMPORT_SOURCE)
                and (frame is None or any(o.device_id == frame for o in i.origins))
                and (album is None or album in i.albums)
            ),
            key=_sort_key,
            reverse=True,
        )
        if not terms:
            return rows
        names = frame_names or {}
        texts = ((i, self._search_text(i, names)) for i in rows)
        # Every word has to appear, each in any field (fields are joined by line breaks).
        return [i for i, text in texts if all(t in text for t in terms)]

    async def list(
        self,
        cursor: str | None,
        limit: int = 60,
        album: str | None = None,
        query: str | None = None,
        view: Literal["all", "imports", "trash"] = "all",
        *,
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> tuple[builtins.list[LibraryImage], str | None]:
        """Return a newest-first page and the cursor of the next page, if any.

        ``view`` picks the live library, the pictures only a frame has, or the trash.
        ``frame`` keeps the images found on that frame (by origin, never by source).
        ``query`` keeps the images that hold every word of it (case and accents ignored) in
        what the panel shows of them; ``frame_names`` lets it find frames by name.
        """
        rows = self._matching(album, query, view, frame, frame_names)
        if cursor:
            rows = [i for i in rows if _sort_key(i) < cursor]
        page = rows[:limit]
        more = len(rows) > limit
        return page, (_sort_key(page[-1]) if page and more else None)

    def count(
        self,
        album: str | None = None,
        query: str | None = None,
        view: Literal["all", "imports", "trash"] = "all",
        frame: str | None = None,
        frame_names: Mapping[str, str] | None = None,
    ) -> int:
        """Return how many images match, for headers like "128 images"."""
        return len(self._matching(album, query, view, frame, frame_names))

    async def set_image_albums(self, image_id: str, album_ids: builtins.list[str]) -> LibraryImage:
        """Make one image a member of exactly album_ids."""
        async with self._lock:
            self._require(image_id)
            for album_id in album_ids:
                self._require_album(album_id)
            self._set_albums(image_id, list(dict.fromkeys(album_ids)))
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
            self._images[image_id] = replace(image, edit=stored)
            await self._persist(image_id)
            return self._images[image_id]

    async def clear_edit(self, image_id: str) -> LibraryImage:
        """Remove the recipe: the image is sent as the original again."""
        async with self._lock:
            image = self._require(image_id)
            self._images[image_id] = replace(image, edit=None)
            await self._persist(image_id)
            return self._images[image_id]

    # ------------------------------------------------------------------ trash

    def pin(self, image_id: str, holder: str) -> None:
        """Keep an image from being trashed while holder needs it."""
        self._pins.setdefault(image_id, set()).add(holder)

    def unpin(self, image_id: str, holder: str) -> None:
        """Release a pin."""
        holders = self._pins.get(image_id, set())
        holders.discard(holder)
        if not holders:
            self._pins.pop(image_id, None)

    async def trash(self, image_id: str, *, force: bool = False) -> None:
        """Move an image to the trash; refuses pinned and (unless forced) protected.

        A protected frame copy may go: it is the library's copy of a picture on a frame (a
        duplicate, a wrongly turned one), the trash keeps it restorable and never purges it by age.
        """
        async with self._lock:
            image = self._require(image_id)
            if self._pins.get(image_id):
                raise LibraryError("Image is in use by a delivery")
            if image.protected and image.source != FRAME_IMPORT_SOURCE and not force:
                raise LibraryError("Image is protected")
            self._images[image_id] = replace(image, trashed_at=dt_util.utcnow())
            await self._persist(image_id)

    async def restore(self, image_id: str) -> None:
        """Take an image out of the trash."""
        async with self._lock:
            image = self._require(image_id)
            self._images[image_id] = replace(image, trashed_at=None)
            await self._persist(image_id)

    async def purge_trash(
        self,
        older_than: timedelta = timedelta(days=TRASH_RETENTION_DAYS),
        image_ids: builtins.list[str] | None = None,
    ) -> int:
        """Delete trashed images older than the retention (or exactly image_ids); return how many.

        Only images in the trash are ever deleted; pinned ones wait for their delivery. A
        protected image is never deleted by age: only an explicit ``image_ids`` purge removes it.
        """
        async with self._lock:
            limit = dt_util.utcnow() - older_than
            gone = [
                i
                for i in self._images.values()
                if i.trashed_at is not None
                and not self._pins.get(i.id)
                and (
                    i.id in image_ids
                    if image_ids is not None
                    else i.trashed_at <= limit and not i.protected
                )
            ]
            for image in gone:
                await self._hass.async_add_executor_job(shutil.rmtree, self._dir(image.id), True)
                self._set_albums(image.id, [])
                del self._images[image.id]
                self._by_sha.pop(image.sha256, None)
            if gone:
                await self._save_index()
            return len(gone)

    # ------------------------------------------------------------------ bytes

    def _original_path(self, image_id: str) -> Path:
        for path in self._dir(image_id).glob("original.*"):
            return path
        raise LibraryError(f"Original of {image_id} is missing")

    def _read_original(self, image_id: str) -> bytes:
        return self._original_path(image_id).read_bytes()

    async def original_path(self, image_id: str) -> Path:
        """Return the path of the stored original, for streaming it."""
        self._require(image_id)
        return await self._hass.async_add_executor_job(self._original_path, image_id)

    async def thumb_bytes(self, image_id: str) -> bytes:
        """Return the WebP thumbnail."""
        self._require(image_id)
        return await self._hass.async_add_executor_job(
            (self._dir(image_id) / "thumb.webp").read_bytes
        )

    def _display(self, image_id: str) -> bytes:
        path = self._dir(image_id) / "display.webp"
        try:
            return path.read_bytes()
        except FileNotFoundError:
            pass
        with Image.open(self._original_path(image_id)) as raw:
            image = ImageOps.exif_transpose(raw).convert("RGB")
            image.thumbnail((DISPLAY_EDGE, DISPLAY_EDGE))
            out = io.BytesIO()
            image.save(out, "WEBP", quality=85)
        _write_atomic(path, out.getvalue())
        return out.getvalue()

    async def display_bytes(self, image_id: str) -> bytes:
        """Return the 1200 px WebP the panel shows large, made once and cached."""
        self._require(image_id)
        return await self._hass.async_add_executor_job(self._display, image_id)

    async def original_bytes(self, image_id: str) -> bytes:
        """Return the original file."""
        self._require(image_id)
        return await self._hass.async_add_executor_job(self._read_original, image_id)

    def _make_variant(
        self, image: LibraryImage, frame: FrameInfo, fit: Literal["cover", "contain"]
    ) -> tuple[str, bytes]:
        # PLC0415: the imaging stack loads on the first variant only, not with the library module.
        from .imaging import prepare_variant, variant_geometry, variant_key  # noqa: PLC0415
        from .imaging_recipe import effective_recipe  # noqa: PLC0415

        # Portrait frames get 1200x1600, landscape frames 1600x1200 (the cloud turns it).
        target, turn = variant_geometry(frame.mounting)
        aspect = "3:4" if frame.mounting in (0, 180) else "4:3"
        edit = effective_recipe(image.edit, aspect)
        key = variant_key(
            image.sha256,
            target,
            frame.mounting,
            image.focal,
            fit,
            frame.contain_background,
            frame.mat_percent,
            image.adjustments,
            frame.model,
            edit,
        )
        path = self._dir(image.id) / "variants" / f"{key}.jpg"
        try:
            return key, path.read_bytes()
        except FileNotFoundError:
            pass
        data = prepare_variant(
            self._read_original(image.id),
            target,
            turn,
            image.focal,
            fit,
            frame.contain_background,
            frame.mat_percent,
            image.adjustments,
            edit,
        )
        path.parent.mkdir(exist_ok=True)
        _write_atomic(path, data)
        return key, data

    async def variant(
        self, image: LibraryImage, frame: FrameInfo, fit: Literal["cover", "contain"]
    ) -> tuple[str, bytes]:
        """Return the variant key and JPEG bytes for a frame, cached on disk."""
        self._require(image.id)
        result: tuple[str, bytes] = await run_gated(
            self._hass, image.width * image.height, self._make_variant, image, frame, fit
        )
        return result

    def _usage(self, trashed: set[str]) -> tuple[dict[str, int], dict[str, int]]:
        """Bytes per kind and what each kind holds.

        Originals and trash count pictures, variants and thumbnails count files.
        """
        totals = {"original": 0, "variant": 0, "thumb": 0, "trash": 0}
        files = {"variant": 0, "thumb": 0}
        pictures: dict[str, set[str]] = {"original": set(), "trash": set()}
        for path in self._root.glob("??/*/**/*"):
            if not path.is_file() or path.name == "meta.json":
                continue
            size = path.stat().st_size
            image_id = path.relative_to(self._root).parts[1]
            if image_id in trashed:
                totals["trash"] += size
                pictures["trash"].add(image_id)
                continue
            kind = (
                "variant"
                if path.parent.name == "variants"
                else "thumb"
                if path.name in ("thumb.webp", "display.webp")
                else "original"
            )
            totals[kind] += size
            if kind == "original":
                pictures["original"].add(image_id)
            else:
                files[kind] += 1
        counts = {
            "original": len(pictures["original"]),
            "variant": files["variant"],
            "thumb": files["thumb"],
            "trash": len(pictures["trash"]),
        }
        return totals, counts

    async def usage(self) -> dict[str, int]:
        """Return bytes on disk per kind (original, variant, thumb) and in the trash."""
        return (await self.usage_detail())[0]

    async def usage_detail(self) -> tuple[dict[str, int], dict[str, int]]:
        """Return bytes per kind and the counts the Settings storage readout names.

        Counts are pictures with an original on disk, variant and thumbnail files, and
        pictures in the trash.
        """
        trashed = {i.id for i in self._images.values() if i.trashed_at is not None}
        result: tuple[dict[str, int], dict[str, int]] = await self._hass.async_add_executor_job(
            self._usage, trashed
        )
        return result

    def free_bytes(self) -> int:
        """Return the free bytes on the disk that holds the library (blocking)."""
        self._root.mkdir(parents=True, exist_ok=True)
        return shutil.disk_usage(self._root).free

    async def check_storage(self) -> None:
        """Raise or clear the low storage and large backup repairs.

        shortcut: runs at setup and after each new image, no timer, so space freed outside Home
        Assistant clears the issue only at the next add or restart; add a daily timer if owners
        report a stale issue.
        """
        # PLC0415: repairs imports runtime, which needs the library at import time (cycle).
        from .repairs import (  # noqa: PLC0415
            async_clear_library_large_for_backup,
            async_clear_storage_low,
            async_raise_library_large_for_backup,
            async_raise_storage_low,
        )

        free = await self._hass.async_add_executor_job(self.free_bytes)
        if free < STORAGE_WARN_FREE_BYTES:
            async_raise_storage_low(self._hass)
        else:
            async_clear_storage_low(self._hass)
        total = sum((await self.usage()).values())
        if total > BACKUP_WARN_BYTES:
            async_raise_library_large_for_backup(self._hass, round(total / 1e9))
        else:
            async_clear_library_large_for_backup(self._hass)

    @property
    def root(self) -> Path:
        """Return the directory the library lives in."""
        return self._root

    # ----------------------------------------------------------------- albums

    async def albums(self) -> builtins.list[Album]:
        """Return all albums, oldest first."""
        return sorted(self._albums.values(), key=lambda a: a.created_at)

    def live_album(self, album: Album) -> Album:
        """Return the album as the panel sees it: members in the trash left out.

        The stored membership keeps trashed ids, so a restore puts the picture back.
        """
        live = [i for i in album.image_ids if (img := self._images.get(i)) and not img.trashed_at]
        cover = album.cover_image_id if album.cover_image_id in live else None
        return replace(album, image_ids=live, cover_image_id=cover or (live[0] if live else None))

    def _require_album(self, album_id: str) -> Album:
        try:
            return self._albums[album_id]
        except KeyError:
            raise LibraryError(f"Album {album_id} not found") from None

    def _album_name(self, name: str, album_id: str | None = None) -> str:
        """Return the trimmed name, refusing a blank one and one another album has (any case)."""
        clean = name.strip()
        if not clean:
            raise LibraryError("Album name is empty")
        wanted = clean.casefold()
        own = self._albums.get(album_id) if album_id else None
        if own is not None and own.name.strip().casefold() == wanted:
            # its own name (in another case) stays allowed,
            # even where an older library holds it twice
            return clean
        others = (a for a in self._albums.values() if a.id != album_id)
        if any(a.name.strip().casefold() == wanted for a in others):
            raise LibraryError(f"An album named {clean!r} already exists")
        return clean

    async def create_album(self, name: str) -> Album:
        """Create an empty album with a name no other album has."""
        async with self._lock:
            album = Album(uuid.uuid4().hex, self._album_name(name), None, [], dt_util.utcnow())
            self._albums[album.id] = album
            await self._save_index()
            return album

    async def rename_album(self, album_id: str, name: str) -> Album:
        """Rename an album to a name no other album has."""
        async with self._lock:
            album = self._require_album(album_id)
            self._albums[album_id] = replace(album, name=self._album_name(name, album_id))
            await self._save_index()
            return self._albums[album_id]

    async def delete_album(self, album_id: str, *, with_images: bool = False) -> builtins.list[str]:
        """Delete an album; its images stay in the library unless with_images.

        With images, every image that is in no other album and not protected goes to the
        trash (restorable); the ids of those are returned.
        """
        async with self._lock:
            album = self._require_album(album_id)
            del self._albums[album_id]
            trashed: builtins.list[str] = []
            now = dt_util.utcnow()
            for image_id in album.image_ids:
                image = self._images[image_id]
                albums = [a for a in image.albums if a != album_id]
                image = replace(image, albums=albums)
                if (
                    with_images
                    and not albums
                    and not image.protected
                    and not self._pins.get(image_id)
                ):
                    image = replace(image, trashed_at=now)
                    trashed.append(image_id)
                self._images[image_id] = image
            await self._persist(*album.image_ids)
            return trashed

    async def set_album_cover(self, album_id: str, image_id: str | None) -> Album:
        """Pick the album's cover; None falls back to its first image."""
        async with self._lock:
            album = self._require_album(album_id)
            if image_id is not None and image_id not in album.image_ids:
                raise LibraryError(f"Image {image_id} is not in album {album_id}")
            self._albums[album_id] = replace(album, cover_image_id=image_id)
            self._refresh_covers()
            await self._save_index()
            return self._albums[album_id]

    async def set_album_images(self, album_id: str, image_ids: builtins.list[str]) -> Album:
        """Make the album contain exactly image_ids, in that order.

        Trashed members are not in the panel's list and stay (after the others), so a
        restore from the trash puts them back into the album.
        """
        async with self._lock:
            album = self._require_album(album_id)
            for image_id in image_ids:
                self._require(image_id)
            kept = [
                i
                for i in album.image_ids
                if i not in image_ids and (img := self._images.get(i)) and img.trashed_at
            ]
            image_ids = [*image_ids, *kept]
            changed = set(album.image_ids) ^ set(image_ids)
            for image_id in changed:
                image = self._images[image_id]
                albums = [a for a in image.albums if a != album_id]
                if image_id in image_ids:
                    albums.append(album_id)
                self._images[image_id] = replace(image, albums=albums)
            self._albums[album_id] = replace(album, image_ids=list(dict.fromkeys(image_ids)))
            self._refresh_covers()
            await self._persist(*changed)
            return self._albums[album_id]


__all__ = ["DiskFullError", "Library", "LibraryError"]
