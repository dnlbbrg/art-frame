"""Decoding for the thumbnail and the large view: gated, shrunk first, rendered once per picture."""

from __future__ import annotations

import asyncio
import io
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from PIL import Image
import pytest

from custom_components.artframe_studio import library_files, library_io
from custom_components.artframe_studio.decode_gate import PixelGate
from custom_components.artframe_studio.library import Library


def encode(image: Image.Image, fmt: str = "PNG", **kwargs: Any) -> bytes:
    """Return the picture as file bytes."""
    out = io.BytesIO()
    image.save(out, fmt, **kwargs)
    return out.getvalue()


def split_picture(size: tuple[int, int]) -> Image.Image:
    """Return a picture red on the left half and blue on the right half."""
    image = Image.new("RGB", size, (0, 0, 255))
    image.paste((255, 0, 0), (0, 0, size[0] // 2, size[1]))
    return image


@pytest.fixture
def acquired(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    """Record the pixels every gate acquire asks for."""
    calls: list[int] = []
    real = PixelGate.acquire

    async def spy(self: PixelGate, pixels: int) -> None:
        calls.append(pixels)
        await real(self, pixels)

    monkeypatch.setattr(PixelGate, "acquire", spy)
    return calls


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def test_adding_a_picture_waits_for_the_decode_budget(
    lib: Library, acquired: list[int]
) -> None:
    await lib.add(encode(split_picture((60, 40))), title=None, source="u")
    assert acquired == [2400]


async def test_the_large_view_waits_for_the_decode_budget(
    lib: Library, acquired: list[int]
) -> None:
    image = await lib.add(encode(split_picture((2000, 1000))), title=None, source="u")
    acquired.clear()
    await lib.display_bytes(image.id)
    assert acquired == [2_000_000]
    acquired.clear()
    await lib.display_bytes(image.id)
    assert acquired == []  # the cached file needs no budget


async def test_parallel_requests_for_one_large_view_render_it_once(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    image = await lib.add(encode(split_picture((2000, 1000))), title=None, source="u")
    renders: list[int] = []
    real = library_files.small_rgb

    def counting(raw: Image.Image, edge: int) -> Image.Image:
        renders.append(edge)
        return real(raw, edge)

    monkeypatch.setattr(library_files, "small_rgb", counting)
    results = await asyncio.gather(*(lib.display_bytes(image.id) for _ in range(3)))
    assert len(renders) == 1
    assert results[0] == results[1] == results[2]
    assert Image.open(io.BytesIO(results[0])).size == (1200, 600)


async def test_a_turn_during_the_render_does_not_leave_the_old_orientation(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    image = await lib.add(encode(split_picture((2000, 1000))), title=None, source="u")
    folder = lib._dir(image.id)
    real_write = library_files.write_atomic
    turned: list[int] = []

    def write_after_turn(path: Path, data: bytes) -> None:
        if path.name == "display.webp" and not turned:
            turned.append(1)
            # what a mounting change does: the new original first, then the cached view goes
            real_write(folder / "original.png", encode(split_picture((1000, 2000))))
            path.unlink(missing_ok=True)
        real_write(path, data)

    monkeypatch.setattr(library_files, "write_atomic", write_after_turn)
    data = await lib.display_bytes(image.id)
    assert Image.open(io.BytesIO(data)).size == (600, 1200)
    assert Image.open(folder / "display.webp").size == (600, 1200)


async def test_a_sixteen_bit_png_is_added_with_a_grey_thumbnail(lib: Library) -> None:
    grey = Image.new("I;16", (64, 48))
    grey.putdata([32768] * (64 * 48))
    image = await lib.add(encode(grey), title=None, source="u")
    assert (image.width, image.height) == (64, 48)
    thumb = Image.open(io.BytesIO(await lib.thumb_bytes(image.id))).convert("RGB")
    assert thumb.getpixel((10, 10)) == pytest.approx((128, 128, 128), abs=3)


async def test_a_palette_picture_keeps_its_colours_in_the_thumbnail(lib: Library) -> None:
    flat = split_picture((960, 960)).convert("P", palette=Image.Palette.ADAPTIVE, colors=2)
    image = await lib.add(encode(flat), title=None, source="u")
    thumb = Image.open(io.BytesIO(await lib.thumb_bytes(image.id))).convert("RGB")
    assert thumb.size == (480, 480)
    assert thumb.getpixel((20, 240)) == pytest.approx((255, 0, 0), abs=12)
    assert thumb.getpixel((460, 240)) == pytest.approx((0, 0, 255), abs=12)


async def test_a_rotated_jpeg_is_stored_with_its_upright_size_and_thumbnail(lib: Library) -> None:
    exif = Image.Exif()
    exif[0x0112] = 6  # to be turned a quarter clockwise: 80 wide and 40 high on disk
    data = encode(split_picture((80, 40)), "JPEG", exif=exif)
    image = await lib.add(data, title=None, source="u")
    assert (image.width, image.height) == (40, 80)
    assert Image.open(io.BytesIO(await lib.thumb_bytes(image.id))).size == (40, 80)


@pytest.mark.parametrize("mode", ["RGB", "L", "P", "CMYK"])
async def test_a_rotated_tiff_is_stored_with_its_upright_size_and_thumbnail(
    lib: Library, mode: str
) -> None:
    exif = Image.Exif()
    exif[0x0112] = 6
    flat = split_picture((80, 40)).convert(mode)
    image = await lib.add(encode(flat, "TIFF", exif=exif), title=None, source="u")
    assert (image.width, image.height) == (40, 80)
    assert Image.open(io.BytesIO(await lib.thumb_bytes(image.id))).size == (40, 80)


def test_a_picture_is_shrunk_before_it_is_copied_at_full_size() -> None:
    big = Image.new("RGB", (3000, 2000), (10, 20, 30))
    small = library_io.small_rgb(Image.open(io.BytesIO(encode(big, "JPEG"))), 480)
    assert small.size == (480, 320)
