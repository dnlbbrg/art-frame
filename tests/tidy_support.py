"""Shared rig of the tidy tests: pictures stored as an old version stored them, a run helper."""

from __future__ import annotations

import asyncio
import hashlib
from typing import Any

from homeassistant.core import HomeAssistant

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_tidy import LibraryTidy
from custom_components.artframe_studio.models import LibraryImage

from .merge_support import merge_rt
from .photo_support import encode, exif_of, picture

TAKEN = "2024:05:01 10:00:00"


def fat(
    seed: int = 1, size: tuple[int, int] = (1200, 900), taken: str | None = TAKEN, quality: int = 98
) -> bytes:
    """Return a photo as an old version stored it: a heavy JPEG, with a capture time."""
    options: dict[str, Any] = {"quality": quality}
    if taken:
        options["exif"] = exif_of(taken=taken)
    return encode(picture(size, seed), "JPEG", **options)


async def legacy(lib: Library, raw: bytes, **fields: Any) -> LibraryImage:
    """Store bytes unchanged, as the library did before the upload optimised them."""
    return await lib.add(
        raw, title=fields.pop("title", None), source=fields.pop("source", "upload")
    )


def tidy_of(
    hass: HomeAssistant, lib: Library, frames: dict[str, Any] | None = None, **parts: Any
) -> LibraryTidy:
    """Return a tidy over a library with the parts of the runtime it reads."""
    rt = merge_rt(lib, **parts)
    rt.frames = frames or {}
    return LibraryTidy(hass, rt)


async def run(tidy: LibraryTidy, action: str) -> None:
    """Start an action and wait for the background run to end."""
    await getattr(tidy, action)()
    if tidy._task is not None:
        await asyncio.wait({tidy._task})


async def snapshot(lib: Library) -> dict[str, tuple[Any, str]]:
    """Return every picture's record and the hash of its original file."""
    out = {}
    for image_id, image in lib._images.items():
        path = await lib.original_path(image_id)
        out[image_id] = (image, hashlib.sha256(path.read_bytes()).hexdigest())
    return out


def sizes(lib: Library) -> dict[str, int]:
    """Return the size of every original on disk."""
    return {i: next(lib._dir(i).glob("original.*")).stat().st_size for i in lib._images}


def status_of(tidy: LibraryTidy) -> dict[str, Any]:
    """Return the tidy's status with plain image links."""
    return tidy.status(lambda path: path)
