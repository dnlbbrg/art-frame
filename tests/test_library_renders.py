"""Thumbnails and display copies made before the colour fix are rebuilt once, on first use."""

from __future__ import annotations

from dataclasses import replace
import io
import json
from pathlib import Path
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio import library_io
from custom_components.artframe_studio.const import PROCESSING_VERSION
from custom_components.artframe_studio.library import Library


def png(color: tuple[int, int, int], size: tuple[int, int] = (40, 30)) -> bytes:
    """Return a small PNG."""
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    """Return a loaded library."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


def _drawing_png() -> bytes:
    """Black square on a transparent background that hides red under its alpha."""
    image = Image.new("RGBA", (100, 100), (255, 0, 0, 0))
    image.paste((0, 0, 0, 255), (40, 40, 60, 60))
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def _pixel(webp: bytes, fraction: tuple[float, float]) -> tuple[int, ...]:
    image = Image.open(io.BytesIO(webp)).convert("RGB")
    return image.getpixel((int(image.width * fraction[0]), int(image.height * fraction[1])))  # type: ignore[return-value]


async def test_display_copy_of_a_transparent_drawing_is_black_on_white(lib: Library) -> None:
    image = await lib.add(_drawing_png(), title=None, source="upload")
    display = await lib.display_bytes(image.id)
    assert _pixel(display, (0.05, 0.05)) == (255, 255, 255)
    assert max(_pixel(display, (0.5, 0.5))) <= 3  # lossy WebP


async def test_thumbnail_made_before_the_colour_fix_is_rebuilt_once_on_first_use(
    lib: Library,
) -> None:
    """A drawing stored by 0.1.7 has an all black thumbnail; it is made again, once."""
    image = await lib.add(_drawing_png(), title=None, source="upload")
    folder = lib._dir(image.id)
    black = io.BytesIO()
    Image.new("RGB", (100, 100)).save(black, "WEBP")
    (folder / "thumb.webp").write_bytes(black.getvalue())
    (folder / "display.webp").write_bytes(black.getvalue())
    lib._images[image.id] = replace(image, render_version=0, avg_color="#000000")

    with patch(
        "custom_components.artframe_studio.library_files.decode", wraps=library_io.decode
    ) as made:
        thumb = await lib.thumb_bytes(image.id)
        await lib.thumb_bytes(image.id)
        display = await lib.display_bytes(image.id)

    assert made.call_count == 1
    assert _pixel(thumb, (0.05, 0.05)) == (255, 255, 255)
    assert _pixel(display, (0.05, 0.05)) == (255, 255, 255)
    assert lib.image(image.id).avg_color != "#000000"
    stored = json.loads((folder / "meta.json").read_text())
    assert stored["render_version"] == PROCESSING_VERSION


async def test_plain_picture_from_before_the_colour_fix_keeps_its_thumbnail(lib: Library) -> None:
    image = await lib.add(png((10, 20, 30)), title=None, source="upload")
    folder = lib._dir(image.id)
    before = (folder / "thumb.webp").read_bytes()
    lib._images[image.id] = replace(image, render_version=0)
    with patch("custom_components.artframe_studio.library_files.decode") as made:
        assert await lib.thumb_bytes(image.id) == before
    made.assert_not_called()
    assert lib.image(image.id).render_version == PROCESSING_VERSION


async def test_sidecar_without_render_version_loads_as_a_picture_to_check(
    hass: HomeAssistant, lib: Library
) -> None:
    image = await lib.add(png((10, 20, 30)), title=None, source="upload")
    meta = lib._dir(image.id) / "meta.json"
    stored = json.loads(meta.read_text())
    del stored["render_version"]
    meta.write_text(json.dumps(stored))
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    assert reloaded.image(image.id).render_version == 0
