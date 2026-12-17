"""Shared rig of the merge tests: a library, pictures with a look, the parts of the runtime."""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import FrameOrigin, LibraryImage

from .fakes import pattern
from .photo_support import jpeg


def merge_rt(lib: Library, **parts: Any) -> Any:
    """The parts of the runtime a merge reads; a scheduler and queues only when asked for."""
    return SimpleNamespace(
        library=lib,
        syncs=parts.get("syncs", {}),
        queues=parts.get("queues", {}),
        scheduler=parts.get("scheduler", SimpleNamespace(repoint_image=lambda old, new: None)),
    )


@pytest.fixture(name="lib")
async def merge_library(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def set_fields(lib: Library, image_id: str, **fields: Any) -> LibraryImage:
    """Change a stored picture directly and index it again."""
    lib._images[image_id] = replace(lib._images[image_id], **fields)
    await lib._persist(image_id)
    lib._rebuild_sha_map()
    return lib._images[image_id]


async def upload(lib: Library, seed: int, **fields: Any) -> LibraryImage:
    """Store a photo through the upload path (it gets its look) and set the fields."""
    image = (await lib.add_upload(jpeg((800, 600), seed), title=None, source="upload")).image
    return await set_fields(lib, image.id, **fields) if fields else image


async def frame_copy(lib: Library, seed: int, *, album: int | None = None) -> LibraryImage:
    """Add a protected copy of a frame picture, found at the given album entry."""
    origin = FrameOrigin("F1", album, f"key{seed}", dt_util.utcnow())
    return await lib.add(
        pattern(seed), title=None, source=FRAME_IMPORT_SOURCE, protected=True, origin=origin
    )
