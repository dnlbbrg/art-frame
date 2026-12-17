"""Shared constants and image helpers of the file size tests."""

from __future__ import annotations

from collections import namedtuple
from io import BytesIO
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio import library_index
from custom_components.artframe_studio.library import Library

BASE = "/api/artframe_studio"
RESOLVE = "custom_components.artframe_studio.importing.media_source.async_resolve_media"
Usage = namedtuple("Usage", "total used free")


def _jpeg(size: tuple[int, int] = (400, 300), **save: Any) -> bytes:
    out = BytesIO()
    Image.new("RGB", size, (180, 40, 40)).save(out, "JPEG", **save)
    return out.getvalue()


def _png(size: tuple[int, int] = (400, 300)) -> bytes:
    out = BytesIO()
    Image.new("RGB", size, (40, 40, 180)).save(out, "PNG")
    return out.getvalue()


def _free(monkeypatch: pytest.MonkeyPatch, free: int) -> None:
    monkeypatch.setattr(library_index.shutil, "disk_usage", lambda _: Usage(0, 0, free))


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library
