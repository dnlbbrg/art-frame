"""Rendering the JPEG variant sent to a frame: geometry, fit, mat, byte budget and cache key.

Sync, run in an executor.
"""

from __future__ import annotations

from hashlib import sha256
from io import BytesIO
import json
from typing import Any, Literal

from PIL import Image, ImageEnhance, ImageFilter, ImageOps

from . import imaging_recipe
from .const import (
    MAX_VARIANT_BYTES,
    PROCESSING_VERSION,
    VARIANT_LANDSCAPE,
    VARIANT_PORTRAIT,
)
from .imaging import InvalidImageError, decode_image
from .imaging_color import normalise

_WHITE = (255, 255, 255)
_QUALITY_START = 92
_QUALITY_STEP = 4
# Pathological sources (pixel noise) only fit below quality 20; ordinary pictures stop far above.
# Below the floor _encode_within_budget smooths once and then refuses.
_QUALITY_MIN = 4


class VariantTooLargeError(InvalidImageError):
    """The frame variant stays above MAX_VARIANT_BYTES even at the quality floor and smoothed."""

    def __init__(self) -> None:
        """Use the delivery reason code."""
        super().__init__("Variant does not fit the frame budget", "variant_too_large")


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
    # The panel draws the mat as an equal border of the shorter side (its own or the frame's).
    percent = edit["mat"]["percent"] if edit and edit["mat"] else mat_percent
    border = round(min(max(percent, 0.0), 40.0) / 100 * min(vw, vh))
    return (max(1, vw - 2 * border), max(1, vh - 2 * border))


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
    image = normalise(ImageOps.exif_transpose(decode_image(original)))
    image = imaging_recipe.orient(image, edit["geometry"]) if edit else _adjust(image, adjustments)

    # Compose upright in the visual orientation, rotate afterwards for the mounting.
    visual = target if mounting in (0, 180) else (target[1], target[0])
    inner = _inner_size(visual, mat_percent, edit)
    offset = ((visual[0] - inner[0]) // 2, (visual[1] - inner[1]) // 2)

    if fit == "cover" or edit:
        # With an edit its own Einpassung wins over the send option: the editor showed it that way.
        # The mat is white unless the edit chose a colour, whatever the fit background is.
        canvas = Image.new("RGB", visual, imaging_recipe.mat_color(edit) or _WHITE)
        frame_ratio = visual[0] / visual[1]
        if edit and edit.get("fit") == "contain":
            picture = imaging_recipe.render_contained(image, edit, inner, frame_ratio)
        else:
            picture = (
                imaging_recipe.render(image, edit, inner, frame_ratio)
                if edit
                else _cover(image, inner, focal)
            )
        canvas.paste(picture, offset)
    else:
        # The mat is white; the background fills the area inside it only.
        canvas = Image.new("RGB", visual, _WHITE)
        if contain_background == "blur":
            background = _cover(image, inner, (0.5, 0.5)).filter(ImageFilter.GaussianBlur(24))
        else:
            background = Image.new("RGB", inner, _parse_color(contain_background))
        canvas.paste(background, offset)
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
    # The blurred border is derived from the picture and would carry its JPEG comment along.
    canvas.info.clear()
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
