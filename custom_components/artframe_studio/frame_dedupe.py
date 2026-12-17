"""One library entry per picture, also after a frame reported it back.

A picture sent from the library comes back when its frame reports it or lists its album. Its
identity is the Look (``imaging_compare.look``) of what a frame received: the
variants the library rendered for the frames, which are upright like the copy a frame's buffer
turns into. A frame's upright picture that looks like the variants of exactly one live library
picture is that picture, so the frame link goes to it and no copy is made. No match, or two and
more (ambiguous), keep a protected copy as before.

Two frame copies of the same picture are one picture too: a frame that reports a picture no
original matches links to the one live frame copy that looks like it (``frame_copy_twin``).

``merge_frame_copies`` runs once per marker version and after every backup of a full frame: every
live frame-only copy that matches exactly one original moves to the trash (restorable, never
deleted here) and its frame links move to the original; then every pair of frame copies that look
like only each other merge into one. A copy a delivery held or a file that could not be read
leaves the run open for the next start.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import TYPE_CHECKING

from .const import DHASH_MAX_DISTANCE, FRAME_IMPORT_SOURCE
from .imaging import InvalidImageError
from .imaging_compare import Look, look, look_distance
from .library_errors import LibraryError
from .library_merge import merge_pictures
from .storage import VersionedStore
from .store_data import stored_dict

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .library import Library
    from .models import LibraryImage
    from .runtime import ArtFrameRuntime

_LOGGER = logging.getLogger(__name__)

# Variant file -> Look (some 30 KB); a variant file never changes, its name is its render key.
# shortcut: kept in memory, so the first match after a start looks at every variant once (some
# 40 ms each); store a smaller look next to the variant once libraries reach a few thousand
# pictures.
_LOOKS: dict[Path, Look] = {}


def _variant_looks(folder: Path) -> list[Look]:
    looks = []
    for path in sorted(folder.glob("*.jpg")):
        if path not in _LOOKS:
            try:
                _LOOKS[path] = look(path.read_bytes())
            except OSError, InvalidImageError:
                continue
        looks.append(_LOOKS[path])
    return looks


# (image id, sha256) -> Look of a frame copy's stored picture; the checksum drops the entry of a
# changed file. shortcut: in memory, so the first match after a start looks at each copy once.
_COPY_LOOKS: dict[tuple[str, str], Look] = {}
# Marker of the current merge run. Every version up to 0.2.0 ran it once and then left a copy of
# each picture a full frame was backed up with, so "merged_v3" makes those fold in as well.
_MERGED_MARKER = "merged_v3"


def _twins(seen: Look, folders: dict[str, Path]) -> list[str]:
    """Return the images with a variant that looks like ``seen``."""

    def alike(folder: Path) -> bool:
        return any(look_distance(seen, v) <= DHASH_MAX_DISTANCE for v in _variant_looks(folder))

    return [image_id for image_id, folder in folders.items() if alike(folder)]


async def library_twin(hass: HomeAssistant, library: Library, stored: bytes) -> str | None:
    """Return the one live library picture (never a frame copy) a frame's upright copy shows.

    None when no picture or more than one looks like it: unsure keeps the copy apart.
    """
    try:
        seen = await hass.async_add_executor_job(look, stored)
    except InvalidImageError:
        return None
    return await _original_of(hass, library, seen)


async def _original_of(hass: HomeAssistant, library: Library, seen: Look) -> str | None:
    folders = {
        i.id: library.variants_dir(i.id)
        for i in await library.live_images()
        if i.source != FRAME_IMPORT_SOURCE
    }
    found = await hass.async_add_executor_job(_twins, seen, folders)
    if len(found) > 1:
        _LOGGER.debug("A frame picture looks like %d library pictures, kept apart", len(found))
    return found[0] if len(found) == 1 else None


async def _copy_looks(
    hass: HomeAssistant, library: Library, copies: list[LibraryImage]
) -> dict[str, Look]:
    """Return the Look of each readable frame copy (cached by id and checksum)."""
    looks: dict[str, Look] = {}
    for copy in copies:
        key = (copy.id, copy.sha256)
        if key not in _COPY_LOOKS:
            try:
                data = await library.original_bytes(copy.id)
                _COPY_LOOKS[key] = await hass.async_add_executor_job(look, data)
            except LibraryError, OSError, InvalidImageError:
                continue
        looks[copy.id] = _COPY_LOOKS[key]
    return looks


def _alike(a: Look, b: Look) -> bool:
    """Return True when two looks are the same picture.

    A flat picture has no edges, so its difference hash is 0 whatever its colour: two flat
    pictures, or a flat one and a nearly flat one, cannot be told apart and stay apart.
    """
    if a.flat or b.flat:
        return False
    return look_distance(a, b) <= DHASH_MAX_DISTANCE


async def frame_copy_twin(
    hass: HomeAssistant, library: Library, stored: bytes, *, protected: bool = False
) -> str | None:
    """Return the one live frame copy a frame's upright picture looks like.

    ``protected`` accepts only a protected copy (the backup before a delete). None when no copy
    or more than one looks like it: unsure keeps the picture apart.
    """
    try:
        seen = await hass.async_add_executor_job(look, stored)
    except InvalidImageError:
        return None
    copies = [
        i
        for i in await library.live_images()
        if i.source == FRAME_IMPORT_SOURCE and (i.protected or not protected)
    ]
    looks = await _copy_looks(hass, library, copies)
    found = [i for i, other in looks.items() if _alike(seen, other)]
    if len(found) > 1:
        _LOGGER.debug("A frame picture looks like %d frame copies, kept apart", len(found))
    return found[0] if len(found) == 1 else None


def kept_frame_copy(library: Library, image_id: str) -> bool:
    """Return True for a frame-only picture outside the trash (the rail counts these)."""
    try:
        image = library.image(image_id)
    except LibraryError:
        return False
    return image.source == FRAME_IMPORT_SOURCE and image.trashed_at is None


async def _fold(
    hass: HomeAssistant, rt: ArtFrameRuntime, keeper_id: str, copy_id: str
) -> tuple[bool, bool]:
    """Merge a copy into its keeper; return (merged, retry).

    A pair a person kept apart is left alone for good (``merge_pictures`` skips it, no retry). A
    copy a delivery holds stays for the next start (retry).
    """
    result = await merge_pictures(hass, rt, [keeper_id, copy_id], keeper_id=keeper_id, auto=True)
    return bool(result.trashed_ids), bool(result.held_ids)


def _has_live_origin(image: LibraryImage) -> bool:
    return any(o.album_id is not None and o.removed_at is None for o in image.origins)


async def _merge_pair(
    hass: HomeAssistant, rt: ArtFrameRuntime, a: LibraryImage, b: LibraryImage
) -> tuple[bool, bool]:
    """Merge two copies of one picture: the one with a live album entry, else the older, stays."""
    keep, drop = sorted((a, b), key=lambda i: (not _has_live_origin(i), i.created_at, i.id))
    return await _fold(hass, rt, keep.id, drop.id)


async def _merge_lookalike_copies(hass: HomeAssistant, rt: ArtFrameRuntime) -> tuple[int, bool]:
    """Merge frame copies that look like only each other; return (merged, retry)."""
    library = rt.library
    copies = [i for i in await library.live_images() if i.source == FRAME_IMPORT_SOURCE]
    looks = await _copy_looks(hass, library, copies)
    retry = len(looks) < len(copies)
    near = {i: {j for j in looks if j != i and _alike(looks[i], looks[j])} for i in looks}
    by_id = {c.id: c for c in copies}
    merged = 0
    for i, others in near.items():
        if len(others) != 1:
            continue
        (j,) = others
        # Only a pair that sees nothing but each other (once, from its first member).
        if near[j] != {i} or i > j:
            continue
        try:
            done, held = await _merge_pair(hass, rt, by_id[i], by_id[j])
            merged += done
            retry = retry or held
        except (LibraryError, OSError) as err:
            _LOGGER.debug("Kept frame copies %s and %s apart until the next start: %s", i, j, err)
            retry = True
    return merged, retry


async def merge_frame_copies(
    hass: HomeAssistant, rt: ArtFrameRuntime, *, force: bool = False
) -> int:
    """Merge every frame-only copy that matches one original or copy; return how many.

    Runs once, or now with ``force`` (after copies were turned or a full frame was backed up).

    Runs after the syncs started, so their maps are loaded. The run counts as done only when no
    copy was skipped for a passing reason (a delivery held it, its file could not be read); else
    the next start tries again, and copies merged before are in the trash and no longer looked at.
    """
    store = VersionedStore(hass, "frame_dedupe", atomic_writes=True)
    if not force and stored_dict(await store.async_load(), store.key).get(_MERGED_MARKER):
        return 0
    library = rt.library
    merged = 0
    retry = False
    for copy in await library.live_images():
        if copy.source != FRAME_IMPORT_SOURCE:
            continue
        # Cached by checksum, so a run after every backup only compares.
        seen = (await _copy_looks(hass, library, [copy])).get(copy.id)
        if seen is None:
            continue  # unreadable: counted below, the next start tries again
        try:
            original = await _original_of(hass, library, seen)
            if original is not None:
                done, held = await _fold(hass, rt, original, copy.id)
                merged += done
                retry = retry or held
        except (LibraryError, OSError) as err:
            _LOGGER.debug("Kept frame copy %s apart until the next start: %s", copy.id, err)
            retry = True
    pairs, pairs_retry = await _merge_lookalike_copies(hass, rt)
    merged += pairs
    if not (retry or pairs_retry):
        await store.async_save({_MERGED_MARKER: True})
    if merged:
        _LOGGER.info("Moved %d frame copies of library pictures to the trash", merged)
    return merged
