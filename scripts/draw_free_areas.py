"""Draw each shipped background's free areas over its photo, to check them by eye.

    .venv/bin/python scripts/draw_free_areas.py <output dir>

Writes areas-<id>.png per background: every free area (manifest `free_areas`, photo fractions)
as a tinted box with its index. Automatic placement hangs a frame fully inside one of them.
"""

from __future__ import annotations

import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw

BACKGROUNDS = Path(__file__).parent.parent / "custom_components/artframe_studio/backgrounds"
COLOURS = ((230, 0, 60), (0, 140, 255), (0, 170, 90), (255, 150, 0), (150, 60, 220), (0, 190, 190))


def main(out: Path) -> None:
    """Write one overlay per shipped background into `out`."""
    out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((BACKGROUNDS / "manifest.json").read_text())
    for entry in manifest["backgrounds"]:
        with Image.open(BACKGROUNDS / entry["file"]) as photo:
            base = photo.convert("RGBA")
        width, height = base.size
        layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer)
        for i, area in enumerate(entry["free_areas"]):
            colour = COLOURS[i % len(COLOURS)]
            box = (
                area["x"] * width,
                area["y"] * height,
                (area["x"] + area["w"]) * width,
                (area["y"] + area["h"]) * height,
            )
            draw.rectangle(box, fill=(*colour, 40), outline=(*colour, 255), width=3)
            draw.text((box[0] + 6, box[1] + 4), str(i), fill=(*colour, 255))
        target = out / f"areas-{entry['id']}.png"
        Image.alpha_composite(base, layer).convert("RGB").save(target)
        print(target)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
