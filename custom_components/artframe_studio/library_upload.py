"""Uploads: the pictures people and automations bring in, stored optimised (library_intake).

``Library.add`` stays for frame copies and starter pictures, which are never re-encoded.
"""

from __future__ import annotations

from dataclasses import dataclass, replace
import hashlib
import shutil
from typing import TYPE_CHECKING, Any
import uuid

from homeassistant.util import dt as dt_util

from .const import DISK_RESERVE_BYTES, PROCESSING_VERSION, TIDY_VERSION
from .decode_gate import pixel_count, run_gated
from .geo_places import place_at
from .library_dupes import dupe_input, keeper_key, near
from .library_errors import AlbumNotFoundError, DiskFullError
from .library_hints import hints_from_bytes
from .library_intake import prepare_upload
from .library_io import BUFFER_NAME, write_atomic
from .library_origins import with_origin
from .library_rewrite import LibraryRewrite
from .library_titles import title_new_upload
from .models import FrameOrigin, ImageCredit, LibraryImage

if TYPE_CHECKING:
    from .wire import Signer


@dataclass(frozen=True, slots=True)
class UploadResult:
    """What ``add_upload`` did: the stored picture and what the upload answer must say about it."""

    image: LibraryImage
    # Only when the 80 MP intake limit forced a reduction (imaging.fit_intake).
    scaled: tuple[int, int] | None
    # The picture as it was before, when the bytes were known and it was not in the trash.
    known: LibraryImage | None
    # The bytes were known and the picture came back from the trash.
    restored: bool
    # The best near duplicate among the live pictures (Library.near_for), else None.
    near: LibraryImage | None


def upload_flags(result: UploadResult, album: str | None, sign: Signer) -> dict[str, Any]:
    """Return the keys an upload answer adds to the ImageEntry; none for a plain new picture."""
    flags: dict[str, Any] = {}
    if result.scaled:
        flags["scaled"] = list(result.scaled)
    if result.known:
        flags |= {"existing": True, "was_in_album": album in result.known.albums}
    if result.restored:
        flags["restored"] = True
    if result.near:
        # PLC0415: wire imports runtime, which needs the library at import time (cycle).
        from .wire import image_entry  # noqa: PLC0415

        flags["near"] = image_entry(result.near, sign)
    return flags


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class LibraryUpload(LibraryRewrite):
    """Storing new pictures: the files of one picture and the upload with its optimised bytes."""

    def _store_new(
        self, image: LibraryImage, data: bytes, ext: str, thumb: bytes, buffer: bytes | None
    ) -> None:
        folder = self._dir(image.id)
        folder.mkdir(parents=True, exist_ok=False)
        try:
            (folder / "variants").mkdir()
            if buffer is not None:
                write_atomic(folder / BUFFER_NAME, buffer)
            write_atomic(folder / f"original.{ext}", data)
            write_atomic(folder / "thumb.webp", thumb)
            self._write_sidecar(image)
        except BaseException:
            shutil.rmtree(folder, ignore_errors=True)
            raise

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
        origins = with_origin(image.origins, origin)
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

    async def _join_known(
        self, image_id: str, albums: list[str], source: str, received: str | None = None
    ) -> UploadResult:
        """Merge an upload whose bytes a picture holds already: albums, out of the trash.

        ``received`` (the upload's own hash, when optimising changed the bytes) is remembered
        on that picture, so the same file is known without a decode next time.
        """
        before = self._images[image_id]
        async with self._rollback(image_id):
            image = await self._merge_existing(image_id, albums, source, False, None)
            if received and received != image.sha256 and received not in image.received_sha256:
                image = replace(image, received_sha256=[*image.received_sha256, received])
                self._images[image_id] = image
                self._by_sha[received] = image_id
                await self._persist(image_id)
        trashed = before.trashed_at is not None
        return UploadResult(image, None, None if trashed else before, trashed, None)

    def near_for(self, image_id: str) -> LibraryImage | None:
        """Return the live picture that looks most like this one (ties: the better keeper).

        The picture itself, pictures in the trash and pairs kept apart never count.
        """
        mine = dupe_input(self._images[image_id])
        found = [
            (distance, keeper_key(other), other.id)
            for i in self._images.values()
            if i.trashed_at is None
            and (distance := near(mine, other := dupe_input(i), self._apart)) is not None
        ]
        return self._images[min(found)[2]] if found else None

    async def add_upload(
        self,
        raw: bytes,
        *,
        title: str | None,
        source: str,
        albums: list[str] | None = None,
        original_name: str | None = None,
        credit: ImageCredit | None = None,
    ) -> UploadResult:
        """Check, optimise and store an upload; bytes the library holds already join albums only.

        Known bytes (the upload as received, or as optimised) return the existing picture with the
        asked albums added and out of the trash, without a decode in the first case.
        """
        albums = albums or []
        async with self._lock:
            for album_id in albums:
                if album_id not in self._albums:
                    raise AlbumNotFoundError(f"Album {album_id} not found")
            received = await self._hass.async_add_executor_job(_sha256, raw)
            if known_id := self._by_sha.get(received):
                return await self._join_known(known_id, albums, source)
            free = await self._hass.async_add_executor_job(self.free_bytes)
            if free - len(raw) < DISK_RESERVE_BYTES:
                raise DiskFullError(f"Only {free} bytes free, the library keeps a reserve")
            prepared = await run_gated(self._hass, pixel_count(raw), prepare_upload, raw)
            sha = await self._hass.async_add_executor_job(_sha256, prepared.data)
            if known_id := self._by_sha.get(sha):
                return await self._join_known(known_id, albums, source, received)
            color, light = await self._hass.async_add_executor_job(hints_from_bytes, prepared.thumb)
            place = (
                await self._hass.async_add_executor_job(place_at, *prepared.gps)
                if prepared.gps
                else None
            )
            image = LibraryImage(
                id=uuid.uuid4().hex,
                sha256=sha,
                title=title,
                description=None,
                albums=[],
                tags=[],
                source=source,
                protected=False,
                width=prepared.width,
                height=prepared.height,
                focal=(0.5, 0.5),
                adjustments={},
                created_at=dt_util.utcnow(),
                avg_color=color,
                edge_light=light,
                credit=credit,
                original_name=original_name,
                render_version=PROCESSING_VERSION,
                received_sha256=[received] if received != sha else [],
                look=prepared.look,
                taken_at=prepared.taken_at,
                taken_subsec=prepared.taken_subsec,
                place=place,
                tidy=TIDY_VERSION,
            )
            async with self._rollback(image.id):
                await self._hass.async_add_executor_job(
                    self._store_new, image, prepared.data, prepared.ext, prepared.thumb, None
                )
                self._images[image.id] = image
                self._by_sha[received] = image.id
                self._by_sha[sha] = image.id
                self._set_albums(image.id, albums)
                await self._persist(image.id)
        await self.check_storage()
        await title_new_upload(self._hass, self, self._images[image.id])
        return UploadResult(
            self._images[image.id], prepared.scaled, None, False, self.near_for(image.id)
        )
