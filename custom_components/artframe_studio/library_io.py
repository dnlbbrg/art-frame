"""Files of the library on disk: atomic writes, decoding and the disk scan of the usage readout."""

from __future__ import annotations

import io
import os
from pathlib import Path
import uuid

from PIL import ExifTags, Image, ImageOps

from .imaging_color import normalise
from .library_errors import LibraryError

ALBUMS_SIDECAR = "albums.json"
BUFFER_NAME = "buffer.bin"
THUMB_EDGE = 480
DISPLAY_EDGE = 1200
# MPO is how Pillow opens many smartphone JPEGs; the file is a JPEG and is served as one.
EXTENSIONS = {
    "JPEG": "jpg",
    "MPO": "jpg",
    "PNG": "png",
    "WEBP": "webp",
    "GIF": "gif",
    "BMP": "bmp",
}


def write_atomic(path: Path, data: bytes) -> None:
    """Write data to path via a temp file, fsync and rename."""
    tmp = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        with tmp.open("wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def flatten(raw: Image.Image) -> Image.Image:
    """Return raw in a mode that shrinks well: 16 bit grey scaled to L, palette and 1 bit to RGB.

    Pillow refuses to resize I;16 and forces nearest neighbour on P and 1. A transparent palette
    picture becomes RGBA.
    """
    if raw.mode.startswith("I;16"):
        wide = raw if raw.mode == "I;16" else raw.convert("I")
        return wide.point(lambda i: i * (1 / 256)).convert("L")
    if raw.mode in ("P", "PA") and (raw.mode == "PA" or raw.info.get("transparency") is not None):
        return raw.convert("RGBA")  # keeps the transparency for normalise to flatten onto white
    if raw.mode in ("P", "PA", "1"):
        return raw.convert("RGB")
    return raw


def small_rgb(raw: Image.Image, edge: int) -> Image.Image:
    """Return the picture upright, 8-bit sRGB on white and at most edge pixels on a side.

    It shrinks first (a JPEG is decoded at a reduced scale), so the full size pixels exist once and
    nothing is copied at that size: that is what keeps a large upload inside the decode budget.
    """
    flat = flatten(raw)
    flat.thumbnail((edge, edge))
    return normalise(ImageOps.exif_transpose(flat))


def decode(data: bytes) -> tuple[int, int, str, bytes]:
    """Return width, height (as displayed), file extension and a WebP thumbnail."""
    try:
        with Image.open(io.BytesIO(data)) as raw:
            fmt = raw.format or ""
            width, height = raw.size
            # Pillow's TIFF plugin already hands the picture back upright when it loads, so only
            # the formats that keep the stored geometry need the swap.
            turned = raw.getexif().get(ExifTags.Base.Orientation) in (5, 6, 7, 8)
            if turned and fmt != "TIFF":
                width, height = height, width
            thumb = small_rgb(raw, THUMB_EDGE)
            out = io.BytesIO()
            thumb.save(out, "WEBP", quality=80)
    except (OSError, ValueError, Image.DecompressionBombError) as err:
        raise LibraryError("File is not a readable image") from err
    return width, height, EXTENSIONS.get(fmt, fmt.lower() or "bin"), out.getvalue()


def write_turned_caches(folder: Path, thumb: bytes) -> None:
    """Write the new thumbnail and drop the display and variant files made from the old pixels."""
    write_atomic(folder / "thumb.webp", thumb)
    (folder / "display.webp").unlink(missing_ok=True)
    for stale in (folder / "variants").glob("*.jpg"):
        stale.unlink()


def scan_usage(root: Path, trashed: set[str]) -> tuple[dict[str, int], dict[str, int]]:
    """Bytes per kind and what each kind holds.

    Originals and trash count pictures, variants and thumbnails count files.
    """
    totals = {"original": 0, "variant": 0, "thumb": 0, "trash": 0}
    files = {"variant": 0, "thumb": 0}
    pictures: dict[str, set[str]] = {"original": set(), "trash": set()}
    for path in root.glob("??/*/**/*"):
        if not path.is_file() or path.name == "meta.json":
            continue
        size = path.stat().st_size
        image_id = path.relative_to(root).parts[1]
        if image_id in trashed:
            totals["trash"] += size
            pictures["trash"].add(image_id)
            continue
        kind = (
            "variant"
            if path.parent.name == "variants"
            else "thumb"
            if path.name in ("thumb.webp", "display.webp")
            else "original"
        )
        totals[kind] += size
        if kind == "original":
            pictures["original"].add(image_id)
        else:
            files[kind] += 1
    counts = {
        "original": len(pictures["original"]),
        "variant": files["variant"],
        "thumb": files["thumb"],
        "trash": len(pictures["trash"]),
    }
    return totals, counts
