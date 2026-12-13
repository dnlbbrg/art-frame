"""One library entry per picture, also after a frame reported it back.

A picture sent from the library comes back when its frame reports it or lists its album. Its
identity is the cloud hash (``imaging.cloud_hash``) of what a frame received: the variants the
library rendered for the frames, which are upright like the copy a frame's buffer turns into. A
frame's upright picture that looks like the variants of exactly one live library picture is that
picture, so the frame link goes to it and no copy is made. No match, or two and more
(ambiguous), keep a protected copy as before.

``merge_frame_copies`` runs once: every live frame-only copy that matches exactly one original
moves to the trash (restorable, never deleted here) and its frame links move to the original. A
copy a delivery held or a file that could not be read leaves the run open for the next start.
"""

from __future__ import annotations

from collections.abc import Mapping
import logging
from pathlib import Path
from typing import TYPE_CHECKING

from .const import DHASH_MAX_DISTANCE, FRAME_IMPORT_SOURCE
from .imaging import InvalidImageError, cloud_hash
from .library import LibraryError
from .models import stored_dict
from .runtime import async_notify_library
from .storage import VersionedStore

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .frame_sync import FrameSync
    from .library import Library
    from .models import LibraryImage

_LOGGER = logging.getLogger(__name__)

# Variant file -> cloud hash; a variant file never changes, its name is its render key.
# shortcut: kept in memory, so the first match after a start hashes every variant once (some
# 30 ms each); store the hash next to the variant once libraries reach a few thousand pictures.
_LOOKS: dict[Path, int] = {}


def _variant_looks(folder: Path) -> list[int]:
    looks = []
    for path in sorted(folder.glob("*.jpg")):
        if path not in _LOOKS:
            try:
                _LOOKS[path] = cloud_hash(path.read_bytes())
            except OSError, InvalidImageError:
                continue
        looks.append(_LOOKS[path])
    return looks


def _twins(look: int, folders: dict[str, Path]) -> list[str]:
    """Return the images with a variant whose cloud hash is close to look."""

    def alike(folder: Path) -> bool:
        return any((look ^ v).bit_count() <= DHASH_MAX_DISTANCE for v in _variant_looks(folder))

    return [image_id for image_id, folder in folders.items() if alike(folder)]


async def library_twin(hass: HomeAssistant, library: Library, stored: bytes) -> str | None:
    """Return the one live library picture (never a frame copy) a frame's upright copy shows.

    None when no picture or more than one looks like it: unsure keeps the copy apart.
    """
    try:
        look = await hass.async_add_executor_job(cloud_hash, stored)
    except InvalidImageError:
        return None
    folders = {
        i.id: library.variants_dir(i.id)
        for i in await library.live_images()
        if i.source != FRAME_IMPORT_SOURCE
    }
    found = await hass.async_add_executor_job(_twins, look, folders)
    if len(found) > 1:
        _LOGGER.debug("A frame picture looks like %d library pictures, kept apart", len(found))
    return found[0] if len(found) == 1 else None


def kept_frame_copy(library: Library, image_id: str) -> bool:
    """Return True for a frame-only picture outside the trash (the rail counts these)."""
    try:
        image = library.image(image_id)
    except LibraryError:
        return False
    return image.source == FRAME_IMPORT_SOURCE and image.trashed_at is None


async def _merge(
    hass: HomeAssistant,
    library: Library,
    copy: LibraryImage,
    original_id: str,
    syncs: list[FrameSync],
) -> None:
    """Move the copy's frame links and albums to the original, then the copy to the trash."""
    for origin in copy.origins:
        await library.add_origin(original_id, origin)
    original = await library.get(original_id)
    albums = [*original.albums, *(a for a in copy.albums if a not in original.albums)]
    if albums != original.albums:
        await library.set_image_albums(original_id, albums)
    # Raises LibraryError while a delivery holds the copy: the copy stays, the original keeps
    # the frame link it already got.
    await library.trash(copy.id, force=True)
    for sync in syncs:
        await sync.repoint(copy.id, original_id)
    async_notify_library(hass, "upsert", [original_id])
    # "trashed" drops the copy from the panel's live views and refreshes the "Von Rahmen" counts.
    async_notify_library(hass, "trashed", [copy.id])


async def merge_frame_copies(
    hass: HomeAssistant,
    library: Library,
    syncs: Mapping[str, FrameSync],
) -> int:
    """Merge, once, every frame-only copy that matches exactly one original; return how many.

    Runs after the syncs started, so their maps are loaded. The run counts as done only when no
    copy was skipped for a passing reason (a delivery held it, its file could not be read); else
    the next start tries again, and copies merged before are in the trash and no longer looked at.
    """
    store = VersionedStore(hass, "frame_dedupe", atomic_writes=True)
    if stored_dict(await store.async_load(), store.key).get("merged"):
        return 0
    merged = 0
    retry = False
    for copy in await library.live_images():
        if copy.source != FRAME_IMPORT_SOURCE:
            continue
        try:
            original = await library_twin(hass, library, await library.original_bytes(copy.id))
            if original is not None:
                await _merge(hass, library, copy, original, list(syncs.values()))
                merged += 1
        except InvalidImageError as err:
            _LOGGER.debug("Kept frame copy %s apart: %s", copy.id, err)
        except (LibraryError, OSError) as err:
            _LOGGER.debug("Kept frame copy %s apart until the next start: %s", copy.id, err)
            retry = True
    if not retry:
        await store.async_save({"merged": True})
    if merged:
        _LOGGER.info("Moved %d frame copies of library pictures to the trash", merged)
    return merged
