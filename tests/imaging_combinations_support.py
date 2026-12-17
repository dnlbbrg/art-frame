"""Helpers for the imaging combination matrix (tests/test_imaging_combinations.py).

Every expected value here is derived independently, never from imaging.py.
"""

from __future__ import annotations

from io import BytesIO
from typing import Any

from PIL import Image

from custom_components.artframe_studio.imaging import upright
from custom_components.artframe_studio.imaging_variant import prepare_variant, variant_geometry

Rgb = tuple[int, int, int]

RED: Rgb = (255, 0, 0)
GREEN: Rgb = (0, 255, 0)
BLUE: Rgb = (0, 0, 255)
YELLOW: Rgb = (255, 255, 0)
BLACK: Rgb = (0, 0, 0)
WHITE: Rgb = (255, 255, 255)
MAT_BLUE: Rgb = (0x33, 0x66, 0xCC)

# The mat is white whatever the fit background is, as the panel draws it. The background only
# colours the picture area of a fitted picture; an invalid hex becomes black.
SOLID_BACKGROUND: dict[str, Rgb] = {
    "black": BLACK,
    "white": WHITE,
    "#3366cc": MAT_BLUE,
    "#zzzzzz": BLACK,
}

# EXIF orientation tag value -> transpose that turns the upright picture into the stored
# pixels (EXIF 2.32, tag 0x0112: 1 upright, 2 mirrored, 3 turned 180, 4 flipped,
# 5 transposed, 6 needs 90 cw to display, 7 transversed, 8 needs 90 ccw to display).
EXIF_STORE: dict[int, Image.Transpose | None] = {
    1: None,
    2: Image.Transpose.FLIP_LEFT_RIGHT,
    3: Image.Transpose.ROTATE_180,
    4: Image.Transpose.FLIP_TOP_BOTTOM,
    5: Image.Transpose.TRANSPOSE,
    6: Image.Transpose.ROTATE_90,
    7: Image.Transpose.TRANSVERSE,
    8: Image.Transpose.ROTATE_270,
}


def quadrants(size: tuple[int, int]) -> Image.Image:
    """Top-left red, top-right green, bottom-left blue, bottom-right yellow."""
    w, h = size
    image = Image.new("RGB", size, RED)
    hw, hh = w // 2, h // 2
    image.paste(GREEN, (hw, 0, w, hh))
    image.paste(BLUE, (0, hh, hw, h))
    image.paste(YELLOW, (hw, hh, w, h))
    return image


def encode(image: Image.Image, fmt: str, **kw: Any) -> bytes:
    out = BytesIO()
    image.save(out, fmt, **kw)
    return out.getvalue()


def decode(data: bytes) -> Image.Image:
    image = Image.open(BytesIO(data))
    image.load()
    return image


def render(
    source: bytes,
    mounting: int,
    fit: str,
    background: str,
    mat: float,
    focal: tuple[float, float] = (0.5, 0.5),
    adjustments: dict[str, float] | None = None,
) -> bytes:
    """Render the variant the way library.py does: geometry first, then the turn."""
    target, turn = variant_geometry(mounting)
    return prepare_variant(
        source,
        target,
        turn,
        focal,
        fit,  # type: ignore[arg-type]
        background,
        mat,
        adjustments or {},
    )


def cloud(variant: Image.Image, mounting: int) -> Image.Image:
    """What the cloud stores: the upload turned counter-clockwise by the frame's mounting.

    Measured 2026-12-12: at 270 a 1600x1200 upload lands turned 90 deg clockwise, at 90 turned
    90 deg counter-clockwise, the way the SwitchBot app's own pictures are stored.
    """
    return variant.rotate(mounting % 360, expand=True) if mounting % 360 else variant


def wall_view(variant: bytes, mounting: int) -> Image.Image:
    """The picture a person sees on the wall: upright(cloud(variant), mounting)."""
    stored = encode(cloud(decode(variant), mounting).convert("RGB"), "PNG")
    return decode(upright(stored, mounting)).convert("RGB")


def near(pixel: Any, colour: Rgb, tol: int = 60) -> bool:
    return all(abs(int(a) - b) <= tol for a, b in zip(pixel[:3], colour, strict=True))


def spread(pixels: list[Any]) -> int:
    """Largest channel difference between any two of the pixels."""
    return max(abs(int(a[c]) - int(b[c])) for a in pixels for b in pixels for c in range(3))


def band(size: tuple[int, int], mat: float) -> int:
    """Mat band width on every side: round(shorter side * mat / 100), mat clamped to 0..40."""
    return round(min(size) * min(max(mat, 0.0), 40.0) / 100)


def picture_box(
    wall: tuple[int, int], fit: str, mat: float, source: tuple[int, int]
) -> tuple[float, float, float, float]:
    """(left, top, width, height) of the visible picture on the wall view."""
    w, h = wall
    edge = band(wall, mat)
    iw, ih = w - 2 * edge, h - 2 * edge
    if fit == "cover":
        return edge, edge, iw, ih
    scale = min(iw / source[0], ih / source[1])
    pw, ph = source[0] * scale, source[1] * scale
    return edge + (iw - pw) / 2, edge + (ih - ph) / 2, pw, ph


def quadrant_mismatches(
    image: Image.Image, box: tuple[float, float, float, float]
) -> list[tuple[str, Any]]:
    """Return the quadrant centres of `box` that do not show the source colour there."""
    left, top, w, h = box
    expected = {
        "top-left": ((left + w / 4, top + h / 4), RED),
        "top-right": ((left + 3 * w / 4, top + h / 4), GREEN),
        "bottom-left": ((left + w / 4, top + 3 * h / 4), BLUE),
        "bottom-right": ((left + 3 * w / 4, top + 3 * h / 4), YELLOW),
    }
    out = []
    for name, ((x, y), colour) in expected.items():
        pixel = image.getpixel((int(x), int(y)))
        if not near(pixel, colour):
            out.append((name, pixel))
    return out


def band_samples(image: Image.Image, mat: float) -> list[Any]:
    """Pixels in the middle of the mat band: four edge midpoints and four corners."""
    w, h = image.size
    dx = dy = band(image.size, mat) // 2
    points = [
        (w // 2, dy),
        (w // 2, h - 1 - dy),
        (dx, h // 2),
        (w - 1 - dx, h // 2),
        (dx, dy),
        (w - 1 - dx, dy),
        (dx, h - 1 - dy),
        (w - 1 - dx, h - 1 - dy),
    ]
    return [image.getpixel(p) for p in points]


def extent(image: Image.Image, background: Rgb, axis: str, at: int) -> int:
    """Length of the run between the first and last pixel that differs from the background."""
    length = image.width if axis == "x" else image.height
    hits = [
        i
        for i in range(length)
        if not near(image.getpixel((i, at) if axis == "x" else (at, i)), background, 80)
    ]
    return hits[-1] - hits[0] + 1 if hits else 0
