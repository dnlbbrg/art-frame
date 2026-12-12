"""Colour hints of a library picture: average colour and a light outer edge."""

from __future__ import annotations

import io

from PIL import Image, ImageStat

# Mean luminance of the outer pixel ring above this draws a hairline ring in the panel.
EDGE_LIGHT_LUMA = 232
FALLBACK_COLOR = "#8a8a82"


def hints(thumb: Image.Image) -> tuple[str, bool]:
    """Return the average colour (#rrggbb) and whether the outer edge is near white."""
    rgb = thumb.convert("RGB")
    red, green, blue = (round(v) for v in ImageStat.Stat(rgb).mean[:3])
    gray = rgb.convert("L")
    width, height = gray.size
    ring = [
        gray.crop(box)
        for box in (
            (0, 0, width, 1),
            (0, height - 1, width, height),
            (0, 0, 1, height),
            (width - 1, 0, width, height),
        )
    ]
    luma = sum(ImageStat.Stat(r).mean[0] for r in ring) / len(ring)
    return f"#{red:02x}{green:02x}{blue:02x}", luma >= EDGE_LIGHT_LUMA


def hints_from_bytes(data: bytes) -> tuple[str, bool]:
    """Return the colour hints of an encoded picture, the fallback when it cannot be read."""
    try:
        with Image.open(io.BytesIO(data)) as thumb:
            return hints(thumb)
    except OSError, ValueError:
        return FALLBACK_COLOR, False
