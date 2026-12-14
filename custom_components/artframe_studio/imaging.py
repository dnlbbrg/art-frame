"""Imaging pipeline: validation, variants, hashing, previews (sync, run in an executor)."""

from __future__ import annotations

from hashlib import sha256
from io import BytesIO
import json
import math
import re
from typing import TYPE_CHECKING, Any, Literal

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps

from . import imaging_recipe
from .const import (
    BAR_INSET,
    BAR_TOLERANCE,
    DHASH_MAX_DISTANCE,
    MAX_UPLOAD_BYTES,
    MAX_UPLOAD_PIXELS,
    MAX_VARIANT_BYTES,
    PROCESSING_VERSION,
    VARIANT_LANDSCAPE,
    VARIANT_PORTRAIT,
)
from .imaging_proof import render_proof

if TYPE_CHECKING:
    from homeassistant.core import HomeAssistant

ALLOWED_FORMATS = ("JPEG", "PNG", "WEBP", "GIF", "BMP", "MPO")
_QUALITY_START = 92
_QUALITY_STEP = 4
# Pathological sources (pixel noise) only fit below quality 20; ordinary pictures stop far above.
# Below the floor _encode_within_budget smooths once and then refuses.
_QUALITY_MIN = 4


class InvalidImageError(ValueError):
    """The bytes are not an acceptable image; `code` and `details` say why."""

    def __init__(self, message: str, code: str = "invalid_image", **details: int | str) -> None:
        """Keep the machine-readable reason next to the message."""
        super().__init__(message)
        self.code = code
        self.details: dict[str, int | str] = details


class VariantTooLargeError(InvalidImageError):
    """The frame variant stays above MAX_VARIANT_BYTES even at the quality floor and smoothed."""

    def __init__(self) -> None:
        """Use the delivery reason code."""
        super().__init__("Variant does not fit the frame budget", "variant_too_large")


def _open(data: bytes) -> Image.Image:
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
            icc = image.info.get("icc_profile")
            upright_image = ImageOps.exif_transpose(image).convert("RGB")
    except InvalidImageError:
        raise
    except Exception as err:
        raise InvalidImageError("Image cannot be decoded") from err
    out = BytesIO()
    upright_image.save(out, "JPEG", quality=_INTAKE_QUALITY, icc_profile=icc)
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


def _parse_color(value: str) -> tuple[int, int, int]:
    if value == "white":
        return (255, 255, 255)
    if value.startswith("#") and len(value) == 7:
        try:
            return (int(value[1:3], 16), int(value[3:5], 16), int(value[5:7], 16))
        except ValueError:
            pass
    return (0, 0, 0)


def _cover(image: Image.Image, size: tuple[int, int], focal: tuple[float, float]) -> Image.Image:
    """Scale to fill size, cropping around the focal point (fractions 0..1)."""
    tw, th = size
    iw, ih = image.size
    scale = max(tw / iw, th / ih)
    cw, ch = min(iw, tw / scale), min(ih, th / scale)
    fx = min(max(focal[0], 0.0), 1.0) * iw
    fy = min(max(focal[1], 0.0), 1.0) * ih
    left = min(max(fx - cw / 2, 0), iw - cw)
    top = min(max(fy - ch / 2, 0), ih - ch)
    return image.resize(size, Image.Resampling.LANCZOS, box=(left, top, left + cw, top + ch))


def _contain(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    iw, ih = image.size
    scale = min(size[0] / iw, size[1] / ih)
    return image.resize(
        (max(1, round(iw * scale)), max(1, round(ih * scale))), Image.Resampling.LANCZOS
    )


def _adjust(image: Image.Image, adjustments: dict[str, float]) -> Image.Image:
    for key, enhancer in (
        ("brightness", ImageEnhance.Brightness),
        ("contrast", ImageEnhance.Contrast),
        ("saturation", ImageEnhance.Color),
    ):
        factor = adjustments.get(key, 1.0)
        if factor != 1.0:
            image = enhancer(image).enhance(factor)
    return image


def variant_geometry(mounting: int) -> tuple[tuple[int, int], int]:
    """Return the size of the upload and the turn the picture needs for a mounting.

    Portrait frames get 1200x1600, landscape frames 1600x1200, always sent upright: the cloud
    turns every upload by the angle set for the frame in the SwitchBot app, so a frame hung at
    90 degrees stores the picture turned 90 degrees counter-clockwise and one at 270 degrees
    turned 90 degrees clockwise (measured on a Gen 1 frame at 90, 2026-12-12). A turn of our own
    would stand the picture on its head. The turn stays in the signature for the variant key.
    """
    if mounting not in (0, 90, 180, 270):
        raise ValueError("mounting must be 0, 90, 180 or 270")
    target = VARIANT_PORTRAIT if mounting in (0, 180) else VARIANT_LANDSCAPE
    return target, 0


def _inner_size(
    visual: tuple[int, int], mat_percent: float, edit: dict[str, Any] | None
) -> tuple[int, int]:
    """Size of the picture inside the mat on a canvas of `visual` pixels."""
    vw, vh = visual
    if edit:
        # The editor draws the mat as an equal border of the shorter side (its own or the frame's).
        percent = edit["mat"]["percent"] if edit["mat"] else mat_percent
        border = round(min(max(percent, 0.0), 40.0) / 100 * min(vw, vh))
        return (max(1, vw - 2 * border), max(1, vh - 2 * border))
    margin = min(max(mat_percent, 0.0), 40.0) / 100
    return (max(1, round(vw * (1 - 2 * margin))), max(1, round(vh * (1 - 2 * margin))))


# PLR0917: runs through async_add_executor_job, which passes positional arguments.
def prepare_variant(  # noqa: PLR0917
    original: bytes,
    target: tuple[int, int],
    mounting: int,
    focal: tuple[float, float],
    fit: Literal["cover", "contain"],
    contain_background: str,
    mat_percent: float,
    adjustments: dict[str, float],
    edit: dict[str, Any] | None = None,
) -> bytes:
    """Render the JPEG sent to the frame, exactly `target` pixels, at most MAX_VARIANT_BYTES.

    `mounting` is the clockwise number of degrees the frame is physically turned, so the
    picture is rotated counter-clockwise by that amount and reads upright on the wall.
    `edit` is the Bildstudio recipe for this aspect (imaging_recipe.effective_recipe); it
    replaces the focal point and the adjustments.
    """
    if mounting not in (0, 90, 180, 270):
        raise ValueError("mounting must be 0, 90, 180 or 270")
    image = ImageOps.exif_transpose(_open(original)).convert("RGB")
    image = imaging_recipe.orient(image, edit["geometry"]) if edit else _adjust(image, adjustments)

    # Compose upright in the visual orientation, rotate afterwards for the mounting.
    visual = target if mounting in (0, 180) else (target[1], target[0])
    inner = _inner_size(visual, mat_percent, edit)
    offset = ((visual[0] - inner[0]) // 2, (visual[1] - inner[1]) // 2)

    if fit == "cover" or edit:
        # With an edit its own Einpassung wins over the send option: the editor showed it that way.
        mat = _parse_color(contain_background) if contain_background != "blur" else (255, 255, 255)
        mat = imaging_recipe.mat_color(edit) or mat
        canvas = Image.new("RGB", visual, mat)
        if edit and edit.get("fit") == "contain":
            picture = imaging_recipe.render_contained(image, edit, inner)
        else:
            picture = (
                imaging_recipe.render(image, edit, inner) if edit else _cover(image, inner, focal)
            )
        canvas.paste(picture, offset)
    else:
        if contain_background == "blur":
            canvas = _cover(image, visual, (0.5, 0.5)).filter(ImageFilter.GaussianBlur(24))
        else:
            canvas = Image.new("RGB", visual, _parse_color(contain_background))
        fitted = _contain(image, inner)
        gap = ((inner[0] - fitted.width) // 2, (inner[1] - fitted.height) // 2)
        canvas.paste(fitted, (offset[0] + gap[0], offset[1] + gap[1]))

    if mounting:
        canvas = canvas.rotate(mounting, expand=True)
    return _encode_within_budget(canvas)


def _quality_steps(canvas: Image.Image) -> bytes | None:
    """Encode as JPEG at the highest quality step that fits MAX_VARIANT_BYTES, None if none does."""
    quality = _QUALITY_START
    while quality >= _QUALITY_MIN:
        out = BytesIO()
        try:
            canvas.save(out, "JPEG", quality=quality, optimize=True)
        except OSError:
            # With optimize=True Pillow buffers at most width x height bytes (well above the
            # budget) and raises when the encode outgrows it, so this quality is too high.
            pass
        else:
            if out.tell() <= MAX_VARIANT_BYTES:
                return out.getvalue()
        quality -= _QUALITY_STEP
    return None


def _encode_within_budget(canvas: Image.Image) -> bytes:
    """Encode within MAX_VARIANT_BYTES at the exact canvas size, or raise VariantTooLargeError.

    When even the quality floor overshoots, the canvas is smoothed once (half size and back,
    same pixel size) and the quality steps run again.
    """
    data = _quality_steps(canvas)
    if data is None:
        width, height = canvas.size
        smooth = canvas.resize((width // 2, height // 2), Image.Resampling.LANCZOS).resize(
            (width, height), Image.Resampling.LANCZOS
        )
        data = _quality_steps(smooth)
    if data is None:
        raise VariantTooLargeError
    return data


# PLR0917: mirrors prepare_variant, so the cache key and the render cannot drift.
def variant_key(  # noqa: PLR0917
    image_sha: str,
    target: tuple[int, int],
    mounting: int,
    focal: tuple[float, float],
    fit: str,
    background: str,
    mat: float,
    adjustments: dict[str, float],
    model: str,
    edit: dict[str, Any] | None = None,
) -> str:
    """Stable cache key for a rendered variant.

    `edit` is the recipe projected onto the target's aspect, so editing the landscape crop
    leaves the portrait variants cached.
    """
    canonical = json.dumps(
        {
            "v": PROCESSING_VERSION,
            "sha": image_sha,
            "target": list(target),
            "mounting": mounting,
            "focal": list(focal),
            "fit": fit,
            "background": background,
            "mat": mat,
            "adjustments": adjustments,
            "model": model,
            "edit": edit,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return sha256(canonical.encode()).hexdigest()


def _content(image: Image.Image) -> Image.Image:
    """Crop the flat bars of a contain fit or a mat, so they do not dominate the hash.

    The bar colour is the top-left pixel. A picture without bars, or one that is flat all over,
    stays whole.
    """
    rgb = image.convert("RGB")
    difference = ImageChops.difference(rgb, Image.new("RGB", rgb.size, rgb.getpixel((0, 0))))
    box = difference.convert("L").point(lambda v: 255 if v > BAR_TOLERANCE else 0).getbbox()
    if box is None:
        return rgb
    # Step in a few pixels: JPEG ringing blurs the edge of the content, so the box edge moves
    # by a pixel between two encodings of the same picture.
    left, top, right, bottom = box
    inset_x = min(BAR_INSET, (right - left - 1) // 2)
    inset_y = min(BAR_INSET, (bottom - top - 1) // 2)
    return rgb.crop((left + inset_x, top + inset_y, right - inset_x, bottom - inset_y))


def _dhash_of(image: Image.Image) -> int:
    """64-bit difference hash over a 9x8 grayscale thumbnail of the content."""
    small = _content(image).convert("L").resize((9, 8), Image.Resampling.LANCZOS)
    pixels: Any = list(small.getdata())
    bits = 0
    for row in range(8):
        for col in range(8):
            bits = (bits << 1) | (pixels[row * 9 + col] > pixels[row * 9 + col + 1])
    return bits


def dhash(data: bytes) -> int:
    """64-bit difference hash of the upright picture."""
    return _dhash_of(ImageOps.exif_transpose(_open(data)))


def _cloud_frame(data: bytes) -> Image.Image:
    """Return an upright picture in one shape for comparing: portrait, 1200 x 1600.

    The cloud re-encodes every upload to 1200 x 1600 and turns it by the mounting set for the
    frame (see ``upright``), so a variant and a frame's copy look alike only once both are
    upright (a frame's buffer goes through ``upright`` first) and in the same shape: a
    landscape picture is turned a quarter clockwise here, on both sides alike.
    """
    image = ImageOps.exif_transpose(_open(data)).convert("RGB")
    if image.width > image.height:
        image = image.rotate(-90, expand=True)
    return image.resize(VARIANT_PORTRAIT, Image.Resampling.LANCZOS)


def cloud_hash(data: bytes) -> int:
    """Identity of a picture: the difference hash of what the cloud stores of it."""
    return _dhash_of(_cloud_frame(data))


def same_image(a: bytes, b: bytes) -> bool:
    """Return True when two upright pictures are the same once the cloud's re-encoding is applied.

    Compare a frame's buffer only after ``upright``: ``shows_sent`` does that.
    """
    return (cloud_hash(a) ^ cloud_hash(b)).bit_count() <= DHASH_MAX_DISTANCE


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


def proof_preview(variant: bytes) -> bytes:
    """Approximate Spectra 6 rendering (Floyd-Steinberg dithered PNG)."""
    return render_proof(_open(variant))


def upright(buffer: bytes, mounting: int) -> bytes:
    """Turn a frame's raw buffer so it reads upright on screen.

    The frame stores every picture in its native portrait buffer, turned against the mounting
    (the cloud turns an upload counter-clockwise by the mounting), so turning the buffer
    clockwise by the mounting shows what a person sees on the wall. Mounting 0 returns the
    bytes unchanged.
    """
    if mounting % 360 == 0:
        return buffer
    image = _open(buffer)
    turned = image.convert("RGB").rotate(-(mounting % 360), expand=True)
    out = BytesIO()
    turned.save(out, "JPEG", quality=90)
    return out.getvalue()


def thumbnail(data: bytes, edge: int = 480) -> bytes:
    """WebP thumbnail with the longest edge at most `edge` (never upscaled)."""
    image = ImageOps.exif_transpose(_open(data)).convert("RGB")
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
