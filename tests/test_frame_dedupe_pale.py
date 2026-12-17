"""A pale picture the cloud recompressed is still found in the library (frame_dedupe.py)."""

from __future__ import annotations

import io
from pathlib import Path

from homeassistant.core import HomeAssistant
from PIL import Image
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.frame_dedupe import library_twin
from custom_components.artframe_studio.library import Library

from .frame_sync_support import Side, frame_library  # noqa: F401


async def test_library_twin_finds_a_pale_picture_the_cloud_recompressed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    """JPEG noise moves the content box of a washed-out picture, not the picture's identity."""
    starter = Path(__file__).parents[1] / "custom_components" / "artframe_studio" / "starter"
    photo = Image.open(starter / "kitten.jpg").convert("RGB")
    pale = Image.blend(photo, Image.new("RGB", photo.size, (250, 250, 247)), 0.7)
    buffer = io.BytesIO()
    pale.save(buffer, "JPEG", quality=95)
    side = Side(hass, aioclient_mock, library, app=False)
    mine = await library.add(buffer.getvalue(), title="pale", source="upload")
    _key, variant = await library.variant(mine, side.info, "cover")
    copy = io.BytesIO()
    Image.open(io.BytesIO(variant)).save(copy, "JPEG", quality=75)
    assert await library_twin(hass, library, copy.getvalue()) == mine.id
