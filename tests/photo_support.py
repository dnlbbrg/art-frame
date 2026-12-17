"""Photos built in memory for the intake tests: smooth colour noise and optional EXIF."""

from __future__ import annotations

import io
import random
from typing import Any

from PIL import Image

EXIF_IFD = 0x8769
GPS_IFD = 0x8825
ORIENTATION = 0x0112


def picture(
    size: tuple[int, int] = (800, 600), seed: int = 1, mode: str = "RGB", grid: int = 24
) -> Image.Image:
    """Return a smooth, many-coloured picture (never mistaken for a graphic).

    ``grid`` is how many random colour cells it has per side: fewer is smoother and compresses
    better, more is more detail.
    """
    rng = random.Random(seed)
    base = Image.frombytes("RGB", (grid, grid), rng.randbytes(grid * grid * 3))
    return base.resize(size, Image.Resampling.BICUBIC).convert(mode)


def exif_of(
    *,
    taken: str | None = None,
    digitized: str | None = None,
    changed: str | None = None,
    subsec: str | None = None,
    orientation: int | None = None,
    gps: tuple[Any, Any, Any, Any] | None = None,
) -> Image.Exif:
    """Return EXIF with the given date strings, orientation and GPS (ref, degrees, ref, degrees)."""
    exif = Image.Exif()
    if orientation is not None:
        exif[ORIENTATION] = orientation
    if changed:
        exif[0x0132] = changed
    detail = exif.get_ifd(EXIF_IFD)
    for tag, value in ((0x9003, taken), (0x9004, digitized), (0x9291, subsec)):
        if value is not None:
            detail[tag] = value
    if gps:
        place = exif.get_ifd(GPS_IFD)
        place[1], place[2], place[3], place[4] = gps
    return exif


def encode(image: Image.Image, fmt: str = "JPEG", **options: Any) -> bytes:
    """Return the picture encoded (JPEG at quality 95 unless told otherwise)."""
    if fmt == "JPEG":
        options.setdefault("quality", 95)
    out = io.BytesIO()
    image.save(out, fmt, **options)
    return out.getvalue()


def jpeg(size: tuple[int, int] = (800, 600), seed: int = 1, **options: Any) -> bytes:
    """Return a photo as a JPEG."""
    return encode(picture(size, seed), "JPEG", **options)
