"""Comparing pictures: difference hash of the content and what the cloud stores of an upload.

Sync, run in an executor.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from PIL import Image, ImageChops, ImageOps

from .const import BAR_INSET, BAR_TOLERANCE, DHASH_MAX_DISTANCE, VARIANT_PORTRAIT
from .imaging import decode_image, upright
from .imaging_color import normalise

_Box = tuple[int, int, int, int]
# What a Look keeps of a picture: 1200 x 1600 shrunk eight times, grey.
_LOOK_SCALE = 8
_LOOK_SIZE = (VARIANT_PORTRAIT[0] // _LOOK_SCALE, VARIANT_PORTRAIT[1] // _LOOK_SCALE)


@dataclass(frozen=True, slots=True)
class Look:
    """A picture as the cloud stores it, small and grey, with the box of its content.

    ``box`` is the part that is not the flat bars of a contain fit or a mat (in ``grey`` pixels),
    None for a picture that is flat all over.
    """

    grey: Image.Image
    box: _Box | None
    # No edges, so the colour tells nothing: no box, or a content hash of 0.
    flat: bool


def _content_box(rgb: Image.Image) -> _Box | None:
    """Return the box of the content: pixels that differ from the top-left pixel (the bar colour).

    None when the picture is flat all over.
    """
    difference = ImageChops.difference(rgb, Image.new("RGB", rgb.size, rgb.getpixel((0, 0))))
    box = difference.convert("L").point(lambda v: 255 if v > BAR_TOLERANCE else 0).getbbox()
    if box is None:
        return None
    # Step in a few pixels: JPEG ringing blurs the edge of the content, so the box edge moves
    # by a pixel between two encodings of the same picture.
    left, top, right, bottom = box
    inset_x = min(BAR_INSET, (right - left - 1) // 2)
    inset_y = min(BAR_INSET, (bottom - top - 1) // 2)
    return (left + inset_x, top + inset_y, right - inset_x, bottom - inset_y)


def _dhash(grey: Image.Image, box: _Box | None) -> int:
    """64-bit difference hash over a 9x8 thumbnail of the box (the whole picture without one)."""
    small = (grey if box is None else grey.crop(box)).resize((9, 8), Image.Resampling.LANCZOS)
    pixels: Any = list(small.getdata())
    bits = 0
    for row in range(8):
        for col in range(8):
            bits = (bits << 1) | (pixels[row * 9 + col] > pixels[row * 9 + col + 1])
    return bits


def dhash(data: bytes) -> int:
    """64-bit difference hash of the content of the upright picture."""
    image = normalise(ImageOps.exif_transpose(decode_image(data)))
    return _dhash(image.convert("L"), _content_box(image))


def _cloud_frame(data: bytes) -> Image.Image:
    """Return an upright picture in one shape for comparing: portrait, 1200 x 1600.

    The cloud re-encodes every upload to 1200 x 1600 and turns it by the mounting set for the
    frame (see ``upright``), so a variant and a frame's copy look alike only once both are
    upright (a frame's buffer goes through ``upright`` first) and in the same shape: a
    landscape picture is turned a quarter clockwise here, on both sides alike.
    """
    image = normalise(ImageOps.exif_transpose(decode_image(data)))
    if image.width > image.height:
        image = image.rotate(-90, expand=True)
    return image.resize(VARIANT_PORTRAIT, Image.Resampling.LANCZOS)


def look(data: bytes) -> Look:
    """Return the Look of a picture: what the cloud stores of it, small, with its content box."""
    frame = _cloud_frame(data)
    box = _content_box(frame)
    if box is not None:
        left, top, right, bottom = box
        box = (
            left // _LOOK_SCALE,
            top // _LOOK_SCALE,
            max(right // _LOOK_SCALE, left // _LOOK_SCALE + 1),
            max(bottom // _LOOK_SCALE, top // _LOOK_SCALE + 1),
        )
    grey = frame.convert("L").resize(_LOOK_SIZE, Image.Resampling.LANCZOS)
    return Look(grey, box, box is None or _dhash(grey, box) == 0)


def look_distance(a: Look, b: Look) -> int:
    """Return how many of 64 hash bits differ between two pictures, the smaller over two boxes.

    Both pictures are hashed inside the same box, once with the content box of each. Two
    encodings of a pale or dark picture put the box of their own content in different places
    (JPEG noise moves it), so comparing each inside its own box compared two different crops.
    A flat picture has no box: with none on either side the whole pictures are compared.
    """
    boxes: list[_Box | None] = [box for box in (a.box, b.box) if box is not None] or [None]
    return min((_dhash(a.grey, box) ^ _dhash(b.grey, box)).bit_count() for box in boxes)


def same_image(a: bytes, b: bytes) -> bool:
    """Return True when two upright pictures are the same once the cloud's re-encoding is applied.

    Compare a frame's buffer only after ``upright``: ``shows_sent`` does that.
    """
    return look_distance(look(a), look(b)) <= DHASH_MAX_DISTANCE


def shows_sent(sent: bytes, frame_copy: bytes, mounting: int) -> bool:
    """Return True when a frame's buffer (what the cloud stores) is the picture we sent.

    The cloud turns an upload counter-clockwise by the frame's mounting (``upright``): at 90
    a landscape variant is stored turned a quarter counter-clockwise, at 270 clockwise. Turned
    upright again, the buffer compares with the upright variant at every mounting.
    """
    return same_image(sent, upright(frame_copy, mounting))


def matching_turn(sent: bytes, frame_copy: bytes, mounting: int) -> int | None:
    """Return the mounting at which a frame's buffer shows the picture we sent, or None.

    The configured ``mounting`` is tried first, then the other quarter turns, so a frame whose
    app mounting differs from the panel setting is still recognised. The caller decides what a
    match at another turn means (``shows_sent`` stays the strict check).
    """
    configured = mounting % 360
    for turn in (configured, *((configured + step) % 360 for step in (180, 90, 270))):
        if shows_sent(sent, frame_copy, turn):
            return turn
    return None
