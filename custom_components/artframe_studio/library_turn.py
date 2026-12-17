"""Turning the library's copies of frame pictures when a frame's mounting changes."""

from __future__ import annotations

from dataclasses import replace
import hashlib
import logging
from pathlib import Path

from homeassistant.util import dt as dt_util

from .const import FRAME_IMPORT_SOURCE, PROCESSING_VERSION
from .library_errors import LibraryError
from .library_files import LibraryFiles
from .library_hints import hints_from_bytes
from .library_io import BUFFER_NAME, decode, write_atomic, write_turned_caches
from .library_origins import with_origin
from .models import LibraryImage

_LOGGER = logging.getLogger(__name__)


def _edited(image: LibraryImage) -> bool:
    """Return True when the picture was edited, adjusted or re-centred."""
    return bool(image.edit is not None or image.adjustments or tuple(image.focal) != (0.5, 0.5))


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


class LibraryTurn(LibraryFiles):
    """Frame copies that follow the mounting of the frame they came from."""

    async def turn_frame_copies(
        self, device_id: str, mounting: int, folded: dict[str, str] | None = None
    ) -> list[str]:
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

        turned: list[str] = []
        async with self._lock:
            for image in list(self._images.values()):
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

    async def record_legacy_mountings(self, device_id: str, mounting: int) -> list[str]:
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
        changed: list[str] = []
        if mounting not in (90, 270):
            return changed
        async with self._lock:
            for image in list(self._images.values()):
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
                async with self._rollback(image.id):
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
            width, height, ext, thumb = decode(data)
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
        # Only a picture whose own bytes these are is the same image. A keeper that holds them
        # through ``received_sha256`` (or this copy was merged into) stays as it is: folding would
        # move the copy's protection and source onto it.
        twin = (
            other != image.id and self._images[other].sha256 == sha and image.merged_into != other
        )
        if twin:
            if await self._fold(image, other, mounting):
                return other
            # Both in the trash: neither shows, so this is no news on every start.
            log = (
                _LOGGER.debug
                if image.trashed_at is not None and self._images[other].trashed_at is not None
                else _LOGGER.warning
            )
            log("Turned frame copy %s equals another image, left as it is", image.id)
            return None

        def write() -> None:
            old = self._original_path(image.id)
            if mounting % 360 or not (folder / BUFFER_NAME).exists():
                write_atomic(folder / BUFFER_NAME, buffer)
            write_atomic(folder / f"original.{ext}", data)
            if old.name != f"original.{ext}":
                old.unlink()
            write_turned_caches(folder, thumb)

        await self._hass.async_add_executor_job(write)
        # The files are new but if the record cannot be written, the old one comes back (rollback):
        # the next pass (the buffer is still there) turns again and writes it.
        async with self._rollback(image.id):
            if self._by_sha.get(image.sha256) == image.id:
                del self._by_sha[image.sha256]
            self._by_sha.setdefault(sha, image.id)
            self._images[image.id] = replace(
                image,
                sha256=sha,
                width=width,
                height=height,
                avg_color=color,
                edge_light=light,
                render_version=PROCESSING_VERSION,
                origins=[replace(o, mounting=mounting) for o in image.origins],
            )
            await self._persist(image.id)
        await self._drop_upright_buffer(image.id, folder, upright_now=not mounting % 360)
        return image.id

    async def _drop_upright_buffer(self, image_id: str, folder: Path, *, upright_now: bool) -> None:
        """Drop an upright copy's buffer, only once the record that says so is persisted."""
        if upright_now:
            # An upright copy is its own buffer; dropped only now that the record says so.
            try:
                await self._hass.async_add_executor_job(
                    lambda: (folder / BUFFER_NAME).unlink(missing_ok=True)
                )
            except OSError as err:
                _LOGGER.debug("Kept the buffer of %s: %s", image_id, err)

    async def _fold(self, image: LibraryImage, other_id: str, mounting: int) -> bool:
        """Move a copy that turned into the bytes of a live image into it, then trash the copy.

        False (nothing changed) when the other image is in the trash or a delivery holds the copy.
        """
        other = self._images[other_id]
        if other.trashed_at is not None or self._pins.get(image.id):
            return False
        origins = other.origins
        for origin in image.origins:
            origins = with_origin(origins, replace(origin, mounting=mounting))
        albums = [*other.albums, *(a for a in image.albums if a not in other.albums)]
        async with self._rollback(other_id, image.id):
            self._set_albums(other_id, albums)
            merged = replace(
                self._images[other_id],
                origins=origins,
                title=other.title if other.title is not None else image.title,
                description=(
                    other.description if other.description is not None else image.description
                ),
            )
            if image.protected and not other.protected:
                merged = replace(merged, protected=True, source=image.source)
            self._images[other_id] = merged
            self._images[image.id] = replace(image, trashed_at=dt_util.utcnow())
            await self._persist(other_id, image.id)
        return True
