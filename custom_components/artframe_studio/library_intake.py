"""Optimised originals: what an upload is stored as, its thumbnail and its look.

Sync, run in an executor through ``decode_gate.run_gated``. A photo is stored at most 2400 px on
the long edge as an sRGB JPEG, upright and without an orientation tag or a GPS fix; a graphic
(transparency, few colours) stays lossless; a file that is lean already keeps its received bytes.
"""

from __future__ import annotations

from dataclasses import dataclass
import io
import logging
from typing import Any, cast

from PIL import ExifTags, Image, ImageCms, ImageOps

from . import photo_facts
from .imaging import decode_image, fit_intake
from .imaging_color import is_srgb, normalise
from .library_io import DISPLAY_EDGE, EXTENSIONS, THUMB_EDGE, flatten, small_rgb

_LOGGER = logging.getLogger(__name__)

PHOTO_EDGE = 2400  # long edge of a stored photo, never upscaled
PHOTO_QUALITY = 88  # JPEG quality, subsampling 4:2:0, optimised Huffman tables, not progressive
KEEP_BYTES_PER_PIXEL = 0.15  # a JPEG this lean and within PHOTO_EDGE is kept byte for byte
MIN_SAVING = 0.10  # a re-encode saving less than this keeps the received bytes
GRAPHIC_COLOURS = 1024  # at most this many colours on a 256 px NEAREST copy: a graphic
# shortcut: a grey picture has at most 256 levels, so it would always pass GRAPHIC_COLOURS; grey
# pictures use this limit, so a drawing in grey stays lossless and a grey photo does not.
GRAPHIC_GREYS = 64
_GRAPHIC_PROBE = 256
_GPS_IFD = 0x8825
_LOOK_SIZE = (17, 16)
_LOOK_BITS = 256
# A look with fewer or more bits set than this belongs to a flat picture (all alike whatever the
# colour), which is no basis for telling pictures apart.
_LOOK_FLAT = 16
_SRGB_PROFILE: list[bytes] = []


@dataclass(frozen=True, slots=True)
class Prepared:
    """An upload ready to store: its bytes, size, thumbnail, look, header facts and what changed."""

    data: bytes
    ext: str
    width: int
    height: int
    thumb: bytes
    look: str | None
    taken_at: str | None
    taken_subsec: str | None
    gps: tuple[float, float] | None
    scaled: tuple[int, int] | None
    kept: bool


@dataclass(frozen=True, slots=True)
class _Optimised:
    data: bytes
    ext: str
    image: Image.Image  # the stored picture's pixels, upright, for the thumbnail and the look
    kept: bool


def _srgb_profile() -> bytes:
    if not _SRGB_PROFILE:
        _SRGB_PROFILE.append(ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes())
    return _SRGB_PROFILE[0]


def _embedded_profile(mode: str, icc: bytes | None) -> bytes | None:
    """Return the profile to embed once ``normalise`` converted the pixels to sRGB.

    An sRGB profile stays as it is, another RGB profile becomes the sRGB one, no profile stays
    none. A profile that cannot be read is kept unconverted (fail open, never a refused upload).
    """
    if not icc or mode != "RGB":
        return None
    try:
        source = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        if is_srgb(source):
            return icc
        return _srgb_profile() if source.profile.xcolor_space == "RGB " else None
    except ImageCms.PyCMSError, OSError, ValueError:
        _LOGGER.debug("Colour profile not readable, kept as it is", exc_info=True)
        return icc


def _is_graphic(image: Image.Image) -> bool:
    """Return True for a picture with real transparency or few colours on a small copy."""
    if "A" in image.getbands():
        lowest = cast("tuple[int, int]", image.getchannel("A").getextrema())[0]
        if lowest < 255:
            return True
    scale = min(1, _GRAPHIC_PROBE / max(image.size))
    probe = image.resize(
        (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
        Image.Resampling.NEAREST,
    )
    limit = GRAPHIC_GREYS if image.mode in ("L", "LA") else GRAPHIC_COLOURS
    return probe.getcolors(limit) is not None


def _reduce(image: Image.Image) -> Image.Image:
    """Return the picture with its long edge at PHOTO_EDGE (LANCZOS), as it is when smaller."""
    long_edge = max(image.size)
    if long_edge <= PHOTO_EDGE:
        return image
    size = (
        max(1, round(image.width * PHOTO_EDGE / long_edge)),  # a hairline keeps one pixel
        max(1, round(image.height * PHOTO_EDGE / long_edge)),
    )
    return image.resize(size, Image.Resampling.LANCZOS)


def _save(image: Image.Image, fmt: str, **options: Any) -> bytes:
    out = io.BytesIO()
    image.save(out, fmt, **options)
    return out.getvalue()


def _optimise(data: bytes) -> _Optimised:
    raw = decode_image(data)
    fmt = raw.format or ""
    icc = raw.info.get("icc_profile")
    exif = raw.getexif()
    # A turn tag or a GPS fix means the received bytes cannot be kept as they are.
    rewrite = exif.get(ExifTags.Base.Orientation, 1) != 1 or bool(exif.get_ifd(_GPS_IFD))
    animated = fmt in ("GIF", "WEBP", "PNG") and bool(getattr(raw, "is_animated", False))
    image = ImageOps.exif_transpose(flatten(raw))
    if animated:  # a re-encode keeps one frame: these stay as received (an MPO is no animation)
        return _Optimised(data, EXTENSIONS.get(fmt, fmt.lower() or "bin"), image, True)
    if image.info.get("transparency") is not None and image.mode in ("RGB", "L"):
        image = image.convert("RGBA")  # the transparent colour key becomes a real alpha band
    within = max(image.size) <= PHOTO_EDGE
    keep = within and not rewrite and fmt != "BMP"
    ext = EXTENSIONS.get(fmt, fmt.lower() or "bin")
    if _is_graphic(image):
        if keep:
            return _Optimised(data, ext, image, True)
        image = _reduce(image)
        return _Optimised(_save(image, "PNG", optimize=True, icc_profile=icc), "png", image, False)
    if (
        keep
        and fmt in ("JPEG", "MPO")
        and len(data) / (image.width * image.height) <= KEEP_BYTES_PER_PIXEL
    ):
        return _Optimised(data, ext, image, True)
    pixels = normalise(_reduce(image))
    options: dict[str, Any] = {
        "quality": PHOTO_QUALITY,
        "subsampling": 2,
        "optimize": True,
        "progressive": False,
    }
    profile = _embedded_profile(pixels.mode, icc)
    if profile:
        options["icc_profile"] = profile
    stored = _save(pixels, "JPEG", **options)
    if not within:
        # It has to be reduced: the smaller of a JPEG and a lossless PNG (a screenshot may win).
        lossless = _save(pixels, "PNG", **({"icc_profile": profile} if profile else {}))
        if len(lossless) < len(stored):
            return _Optimised(lossless, "png", pixels, False)
    if keep and len(stored) > len(data) * (1 - MIN_SAVING):
        return _Optimised(data, ext, image, True)
    return _Optimised(stored, "jpg", pixels, False)


def optimise_original(data: bytes) -> tuple[bytes, str, int, int, bool]:
    """Return the bytes to store, their extension, the upright width and height, and kept.

    ``kept`` is True when ``data`` is returned unchanged. Raises InvalidImageError.
    """
    done = _optimise(data)
    return done.data, done.ext, *done.image.size, done.kept


def look_of(image: Image.Image) -> str | None:
    """Return the perceptual hash of an upright picture: 64 hex digits, None for a flat picture.

    256 brightness gradients (is a pixel brighter than its right neighbour) over a 17 by 16 copy
    of the picture at the size of ``display.webp``.
    """
    grey = small_rgb(image.copy(), DISPLAY_EDGE).convert("L")
    rows = grey.resize(_LOOK_SIZE, Image.Resampling.LANCZOS).tobytes()
    width, height = _LOOK_SIZE
    bits = 0
    for y in range(height):
        row = rows[y * width : (y + 1) * width]
        for x in range(width - 1):
            bits = (bits << 1) | (row[x] > row[x + 1])
    ones = bits.bit_count()
    if ones < _LOOK_FLAT or ones > _LOOK_BITS - _LOOK_FLAT:
        return None
    return f"{bits:064x}"


def look_distance(a: str, b: str) -> int:
    """Return how many of the 256 bits two looks differ in."""
    return (int(a, 16) ^ int(b, 16)).bit_count()


def _thumb(image: Image.Image) -> bytes:
    return _save(small_rgb(image.copy(), THUMB_EDGE), "WEBP", quality=80)


def prepare_upload(raw: bytes) -> Prepared:
    """Return everything an upload is stored with: facts, optimised bytes, thumbnail and look.

    The header facts are read before ``fit_intake``, whose JPEG reduction drops the EXIF block.
    Raises InvalidImageError as ``fit_intake`` does.
    """
    facts = photo_facts.read(raw)
    data, scaled = fit_intake(raw)
    done = _optimise(data)
    return Prepared(
        data=done.data,
        ext=done.ext,
        width=done.image.width,
        height=done.image.height,
        thumb=_thumb(done.image),
        look=look_of(done.image),
        taken_at=facts.taken_at,
        taken_subsec=facts.taken_subsec,
        gps=facts.gps,
        scaled=scaled,
        kept=done.kept,
    )
