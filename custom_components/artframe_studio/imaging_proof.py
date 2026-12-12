"""Approximate Spectra 6 proof rendering (sync, run in an executor)."""

from __future__ import annotations

from io import BytesIO

from PIL import Image

# Approximate Spectra 6 palette: black, white, red, yellow, blue, green.
_SPECTRA6 = (
    (0, 0, 0),
    (255, 255, 255),
    (178, 19, 24),
    (239, 222, 68),
    (5, 64, 158),
    (35, 106, 66),
)


def render_proof(image: Image.Image) -> bytes:
    """Dither a decoded picture to the Spectra 6 palette (Floyd-Steinberg) and encode a PNG."""
    palette = Image.new("P", (1, 1))
    palette.putpalette([c for rgb in _SPECTRA6 for c in rgb])
    out = BytesIO()
    image.convert("RGB").quantize(palette=palette, dither=Image.Dither.FLOYDSTEINBERG).convert(
        "RGB"
    ).save(out, "PNG")
    return out.getvalue()
