"""Titles in use: what a new upload and a new frame copy are called, and the plan for the library.

``auto_title`` is the pure rule; this module reads the facts off pictures and frames, and writes
the result back through ``Library.set_auto_title``. A title a person typed is never touched.
"""

from __future__ import annotations

from collections.abc import Mapping
from io import BytesIO
from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util
from PIL import Image

from .auto_title import TitleInput, base_title, plan_titles
from .const import FRAME_IMPORT_SOURCE, TIDY_VERSION
from .decode_gate import pixel_count, run_gated
from .library_errors import LibraryError
from .library_intake import look_of
from .models import LibraryImage
from .runtime import async_find_runtime

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

    from .library_rewrite import LibraryRewrite
    from .models import FrameInfo


def title_language(hass: HomeAssistant) -> str:
    """Return the language of titles: German for a German Home Assistant, else English."""
    return "de" if hass.config.language.startswith("de") else "en"


def title_input(image: LibraryImage, frames: Mapping[str, FrameInfo]) -> TitleInput:
    """Return what a title is made from, read off a picture.

    A frame copy is named after the frame it was first found on and that day (the cloud strips
    every EXIF field, so these are the only true facts).
    """
    found = min(image.origins, key=lambda o: o.added_at) if image.origins else None
    frame = frames.get(found.device_id) if found else None
    return TitleInput(
        id=image.id,
        title=image.title,
        title_auto=image.title_auto,
        original_name=image.original_name,
        source=image.source,
        taken_at=image.taken_at,
        taken_subsec=image.taken_subsec,
        place=image.place,
        frame_name=frame.name if frame else None,
        found_at=dt_util.as_local(found.added_at) if found else None,
        created_at=dt_util.as_local(image.created_at),
    )


def plan_library_titles(
    images: list[LibraryImage], frames: Mapping[str, FrameInfo], language: str
) -> dict[str, str]:
    """Return image id to new title for every live picture whose auto title would change."""
    live = [title_input(i, frames) for i in images if i.trashed_at is None]
    return plan_titles(live, language)


async def retitle_day(hass: HomeAssistant, library: LibraryRewrite, image_id: str) -> None:
    """Title a picture and give it and its auto titled day mates their time.

    Only pictures that share the picture's base title (one place and day) can change, so the
    rest of the library keeps its titles until the tidy.
    """
    runtime = async_find_runtime(hass)
    frames = runtime.frames if runtime else {}
    language = title_language(hass)
    mine = title_input(library.image(image_id), frames)
    if (base := base_title(mine, language)) is None:
        return
    mates = [
        i
        for i in await library.live_images()
        if base_title(title_input(i, frames), language) == base
    ]
    for mate_id, title in plan_library_titles(mates, frames, language).items():
        await library.set_auto_title(mate_id, title)


async def title_new_upload(
    hass: HomeAssistant, library: LibraryRewrite, image: LibraryImage
) -> None:
    """Give a new upload its place and date title when it carries a capture time.

    Without one the title the caller gave stays: the upload day is not the day of the picture.
    """
    if image.taken_at:
        await retitle_day(hass, library, image.id)


def look_of_bytes(data: bytes) -> str | None:
    """Return the look of a stored picture (blocking, for the decode gate)."""
    with Image.open(BytesIO(data)) as image:
        return look_of(image)


async def title_frame_copy(hass: HomeAssistant, library: LibraryRewrite, image_id: str) -> None:
    """Finish a frame copy that was just stored: its look, its tidy version and its title.

    The title names the frame and the day: the frame name is read from the runtime by the device
    id of the copy's origin, so frame sync passes nothing but the copy. Only a title nobody typed
    is replaced. A copy that fails to decode keeps no look and is still marked: the tidy has
    nothing more to say about it.
    """
    try:
        data = await library.original_bytes(image_id)
        look = await run_gated(hass, pixel_count(data), look_of_bytes, data)
    except LibraryError, OSError:
        look = None
    await library.set_facts(image_id, look=look, tidy=TIDY_VERSION)
    if library.image(image_id).source == FRAME_IMPORT_SOURCE:
        await retitle_day(hass, library, image_id)
