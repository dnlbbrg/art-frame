"""Imaging core: decoding, intake limits, turning a frame buffer upright, thumbnails and previews.

Sync, run in an executor. Rendering variants is in ``imaging_variant``, comparing pictures in
``imaging_compare``.
"""

from __future__ import annotations

from io import BytesIO
import math
import re
from typing import TYPE_CHECKING, Any

from PIL import Image, ImageOps

from .const import MAX_UPLOAD_BYTES, MAX_UPLOAD_PIXELS
from .imaging_color import normalise
from .imaging_proof import render_proof

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP", "GIF", "BMP", "MPO")


class InvalidImageError(ValueError):
    """The bytes are not an acceptable image; `code` and `details` say why."""

    def __init__(self, message: str, code: str = "invalid_image", **details: int | str) -> None:
        """Keep the machine-readable reason next to the message."""
        super().__init__(message)
        self.code = code
        self.details: dict[str, int | str] = details


def decode_image(data: bytes) -> Image.Image:
    """Decode the bytes to a loaded picture, or raise InvalidImageError."""
    try:
        image = Image.open(BytesIO(data))
        image.load()
    except Exception as err:  # Pillow raises many types for bad input
        raise InvalidImageError("Image cannot be decoded") from err
    return image


# shortcut: parses Pillow's bomb message, if a Pillow upgrade changes the text the megapixels are
# omitted and the message drops the number; read the header ourselves if that ever happens.
_BOMB_PIXELS = re.compile(r"\((\d+) pixels\)")
_DRAFT_SCALES = (2, 4, 8)
_INTAKE_QUALITY = 92


def _too_many_pixels(pixels: int | None) -> InvalidImageError:
    details: dict[str, int | str] = (
        {} if pixels is None else {"megapixels": math.ceil(pixels / 1e6)}
    )
    return InvalidImageError("Image has too many pixels", "too_many_pixels", **details)


def _draft_scale(width: int, height: int) -> int | None:
    """Smallest JPEG draft divisor that brings the pixels to MAX_UPLOAD_PIXELS, if any."""
    for n in _DRAFT_SCALES:
        if math.ceil(width / n) * math.ceil(height / n) <= MAX_UPLOAD_PIXELS:
            return n
    return None


def _scaled_jpeg(data: bytes, width: int, height: int) -> tuple[bytes, tuple[int, int]]:
    """Decode a JPEG at a reduced scale (Pillow draft) and encode it again, turned upright."""
    n = _draft_scale(width, height)
    if n is None:
        raise _too_many_pixels(width * height)
    try:
        with Image.open(BytesIO(data)) as image:
            image.draft("RGB", (width // n, height // n))
            if image.width * image.height > MAX_UPLOAD_PIXELS:
                raise _too_many_pixels(width * height)
            upright_image = normalise(ImageOps.exif_transpose(image))
    except InvalidImageError:
        raise
    except Exception as err:
        raise InvalidImageError("Image cannot be decoded") from err
    out = BytesIO()
    upright_image.save(out, "JPEG", quality=_INTAKE_QUALITY)
    return out.getvalue(), upright_image.size


def fit_intake(data: bytes) -> tuple[bytes, tuple[int, int] | None]:
    """Check an incoming picture against every intake limit; scale a too large JPEG.

    Returns the bytes to store and the new (width, height) when it scaled, None otherwise.
    Raises InvalidImageError with code too_large, too_many_pixels, unsupported_format or
    invalid_image. Pillow's global MAX_IMAGE_PIXELS is shared with Home Assistant and never set.
    """
    if len(data) > MAX_UPLOAD_BYTES:
        raise InvalidImageError("Image file is too large", "too_large", size_bytes=len(data))
    try:
        image = Image.open(BytesIO(data))
    except Image.DecompressionBombError as err:
        match = _BOMB_PIXELS.search(str(err))
        raise _too_many_pixels(int(match.group(1)) if match else None) from err
    except Exception as err:
        raise InvalidImageError("Image cannot be decoded") from err
    with image:
        width, height = image.size
        fmt = image.format or ""
        if fmt not in ALLOWED_FORMATS:
            raise InvalidImageError(
                f"Unsupported image format {fmt or 'unknown'}",
                "unsupported_format",
                format=fmt or "unknown",
            )
        if width * height > MAX_UPLOAD_PIXELS:
            if fmt not in ("JPEG", "MPO"):
                raise _too_many_pixels(width * height)
            return _scaled_jpeg(data, width, height)
        try:
            image.load()
        except Exception as err:
            raise InvalidImageError("Image cannot be decoded") from err
    return data, None


def proof_preview(variant: bytes) -> bytes:
    """Approximate Spectra 6 rendering (Floyd-Steinberg dithered PNG)."""
    return render_proof(decode_image(variant))


def upright(buffer: bytes, mounting: int) -> bytes:
    """Turn a frame's raw buffer so it reads upright on screen.

    The frame stores every picture in its native portrait buffer, turned against the mounting
    (the cloud turns an upload counter-clockwise by the mounting), so turning the buffer
    clockwise by the mounting shows what a person sees on the wall. Mounting 0 returns the
    bytes unchanged.
    """
    if mounting % 360 == 0:
        return buffer
    image = decode_image(buffer)
    turned = image.convert("RGB").rotate(-(mounting % 360), expand=True)
    out = BytesIO()
    turned.save(out, "JPEG", quality=90)
    return out.getvalue()


def thumbnail(data: bytes, edge: int = 480) -> bytes:
    """WebP thumbnail with the longest edge at most `edge` (never upscaled)."""
    image = normalise(ImageOps.exif_transpose(decode_image(data)))
    image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
    out = BytesIO()
    image.save(out, "WEBP", quality=80)
    return out.getvalue()


async def cached_upright(hass: HomeAssistant, holder: Any, mounting: int) -> bytes | None:
    """Turn ``holder.cached`` upright for ``mounting`` and keep the result on the holder.

    The result is reused while the same bytes object is cached and the mounting is the same,
    so a panel that asks often decodes and encodes the picture once.
    """
    source: bytes | None = holder.cached
    if source is None:
        return None
    hit: tuple[bytes, int, bytes] | None = getattr(holder, "upright_cache", None)
    if hit is not None and hit[0] is source and hit[1] == mounting:
        return hit[2]
    body: bytes = await hass.async_add_executor_job(upright, source, mounting)
    holder.upright_cache = (source, mounting, body)
    return body
