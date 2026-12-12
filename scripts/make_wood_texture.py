"""Render the walnut grain tiles the Gen 2 frame is drawn with.

Run from the repo root with numpy and Pillow available:

    python3 scripts/make_wood_texture.py

Writes two seamless grain overlays to custom_components/artframe_studio/materials/:
walnut-grain-h.webp (grain runs horizontally, for the top and bottom bars) and walnut-grain-v.webp
(the same tile turned, for the side bars). A tile is an RGBA overlay: one dark rosy-brown pigment,
the grain in alpha, drawn over the frame's own wood colour, so one file serves both themes and a
tile that fails to load leaves plain wood.

The grain follows the vendor render of the AI Art Frame 2: long, crisp, near-parallel lines about
one per millimetre (the tile is 21.25 mm across the grain), of varying width and darkness, each
fading in and out along its length, a few lighter streaks between them, faint pores and soft
figure. The lines are level sets of a slowly warped coordinate, so they stay continuous and never
smear. Every term is periodic, so the tile repeats without a seam. Fixed seed: reproducible.
"""

from __future__ import annotations

from pathlib import Path
import sys

import numpy as np
from PIL import Image

OUT = Path(__file__).parent.parent / "custom_components/artframe_studio/materials"
W, H = 2048, 256  # 170 x 21.25 mm of wood, as af-frame maps the tile
DARK = (46, 24, 24)  # the vendor render's grain lines (#3c2420 to #4c2c28), a touch deeper
SEED = 7
# line families: lines per tile across the grain, weight, half width in line spacings
FAMILIES = ((26, 0.8, 0.11), (11, 0.55, 0.18), (61, 0.25, 0.07))


def _noise(rng: np.random.Generator, lx: float, ly: float) -> np.ndarray:
    """Periodic Gaussian noise: correlation length lx along the grain, ly across it."""
    white = rng.standard_normal((H, W))
    fx = np.fft.fftfreq(W)[None, :]
    fy = np.fft.fftfreq(H)[:, None]
    keep = np.exp(-2 * (np.pi**2) * ((fx * lx) ** 2 + (fy * ly) ** 2))
    out = np.fft.ifft2(np.fft.fft2(white) * keep).real
    return (out - out.mean()) / out.std()


def _lines(y: np.ndarray, count: int, drift: np.ndarray, width: float) -> np.ndarray:
    """Thin lines along the grain: 1 on a line, falling off across it."""
    t = y / H * count + drift
    d = np.abs(t - np.round(t))
    return np.exp(-((d / width) ** 2))


def field(seed: int = SEED) -> np.ndarray:
    """Grain strength in -1..1: positive darker than the wood, negative lighter."""
    rng = np.random.default_rng(seed)
    # the whole grain waves slowly along the bar
    y = np.arange(H)[:, None] + 3.0 * _noise(rng, 700, 60) + 1.2 * _noise(rng, 250, 20)
    out = np.zeros((H, W))
    for count, weight, width in FAMILIES:
        drift = 0.35 * _noise(rng, 900, 40)  # lines merge and part slowly
        fade = np.clip(0.5 + 0.6 * _noise(rng, 420, 2.0), 0.05, 1.2)
        out += weight * fade * _lines(y, count, drift, width)
    # lighter streaks between the lines, where the cut catches the light
    fade = np.clip(0.4 + 0.6 * _noise(rng, 600, 2.0), 0, 1.2)
    out -= 0.45 * fade * _lines(y, 9, 0.3 * _noise(rng, 900, 40), 0.12)
    out += 0.12 * _noise(rng, 6, 0.6)  # pores: very short, faint
    out += 0.25 * _noise(rng, 900, 30)  # soft figure
    out -= out.mean()
    return out / np.abs(out).max()


def main() -> int:
    """Write both tiles and report their size."""
    OUT.mkdir(parents=True, exist_ok=True)
    rgba = np.zeros((H, W, 4), np.uint8)
    rgba[..., :3] = DARK
    rgba[..., 3] = np.round(np.clip(0.18 + 0.75 * field(), 0, 0.92) * 255).astype(np.uint8)
    tile = Image.fromarray(rgba, "RGBA")
    for name, image in (("h", tile), ("v", tile.transpose(Image.Transpose.ROTATE_90))):
        path = OUT / f"walnut-grain-{name}.webp"
        image.save(path, "WEBP", quality=72, alpha_quality=72, method=6, exact=True)
        print(f"{path.name}: {path.stat().st_size} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
