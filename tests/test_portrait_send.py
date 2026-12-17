"""A portrait picture sent to a portrait frame fills the portrait canvas, whatever the stored shape.

Every picture is built here with Pillow. The mat is white and the picture never has a bright
pixel, so the picture area of a rendered variant is the box of pixels with a dark channel.
"""

from __future__ import annotations

from dataclasses import replace
import io
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from PIL import Image, ImageChops, ImageDraw
import pytest

from custom_components.artframe_studio.const import VARIANT_LANDSCAPE, VARIANT_PORTRAIT
from custom_components.artframe_studio.library import Library
from tests.fakes import cloud_copy, frame_info

type Box = tuple[int, int, int, int]

_TOP = (200, 30, 30)
_MIDDLE = (60, 120, 60)
_BOTTOM = (30, 30, 200)


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    """Return a loaded library."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


def _upright(size: tuple[int, int]) -> Image.Image:
    """Return the picture as it reads on the wall: red top band, green middle, blue bottom band."""
    width, height = size
    image = Image.new("RGB", size, _MIDDLE)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, width, height // 7), fill=_TOP)
    draw.rectangle((0, height - height // 7, width, height), fill=_BOTTOM)
    return image


def _jpeg(image: Image.Image, orientation: int = 1) -> bytes:
    """Return the file a camera stores: the pixels `image` shows after the orientation tag."""
    # The stored pixels are the displayed ones turned back, so the tag turns them forward again.
    stored = {
        1: image,
        6: image.transpose(Image.Transpose.ROTATE_90),
        8: image.transpose(Image.Transpose.ROTATE_270),
    }[orientation]
    exif = Image.Exif()
    exif[0x0112] = orientation
    out = io.BytesIO()
    stored.save(out, "JPEG", quality=92, exif=exif)
    return out.getvalue()


def _box(jpeg: bytes) -> Box:
    """Return the bounding box of the picture on the canvas (everything that is not white mat)."""
    red, green, blue = Image.open(io.BytesIO(jpeg)).convert("RGB").split()
    darkest = ImageChops.darker(ImageChops.darker(red, green), blue)
    box = darkest.point(lambda value: 255 if value < 128 else 0).getbbox()
    assert box is not None, "the variant holds no picture at all"
    return box


def _area(jpeg: bytes) -> tuple[int, int]:
    left, top, right, bottom = _box(jpeg)
    return right - left, bottom - top


def _reads_upright(jpeg: bytes) -> bool:
    """Return True when the red band is at the top and the blue band at the bottom."""
    image = Image.open(io.BytesIO(jpeg)).convert("RGB")
    width, height = image.size
    top = image.getpixel((width // 2, height // 40))
    bottom = image.getpixel((width // 2, height - height // 40))
    return top[0] > 150 > top[2] and bottom[2] > 150 > bottom[0]


def _recipe(crops: dict[str, Any], finish: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return a recipe v2 with the given crops and finish."""
    return {
        "v": 2,
        "rev": 1,
        "geometry": {
            "rot90": 0,
            "flip_h": False,
            "flip_v": False,
            "straighten": 0,
            "perspective": {"v": 0, "h": 0},
        },
        "tone": {
            "exposure": 0,
            "contrast": 0,
            "highlights": 0,
            "shadows": 0,
            "saturation": 0,
            "warmth": 0,
            "sharpness": 0,
            "helper": None,
        },
        "focal_o": [0.5, 0.5],
        "crops": crops,
        "finish": finish or {"fit": "cover", "mat": None},
    }


def _crop(ar: str, ratio: float | None = None) -> dict[str, Any]:
    crop: dict[str, Any] = {"cx": 0.5, "cy": 0.5, "size": 1.0, "ar": ar}
    if ratio is not None:
        crop["ratio"] = ratio
    return crop


@pytest.mark.parametrize("orientation", [1, 6, 8])
async def test_portrait_with_exif_orientation_fills_the_portrait_variant(
    lib: Library, orientation: int
) -> None:
    """Cause A: a stored original that still carries the tag is turned upright on every path."""
    image = await lib.add(
        _jpeg(_upright((2100, 2800)), orientation), title="portrait", source="upload"
    )
    assert (image.width, image.height) == (2100, 2800)

    _, variant = await lib.variant(image, frame_info(mounting=0), "cover")

    assert Image.open(io.BytesIO(variant)).size == VARIANT_PORTRAIT
    assert _area(variant) == VARIANT_PORTRAIT
    assert _reads_upright(variant)
    display = await lib.display_bytes(image.id)
    assert Image.open(io.BytesIO(display)).size[0] < Image.open(io.BytesIO(display)).size[1]
    assert _reads_upright(display)


@pytest.mark.parametrize("fit", ["cover", "contain"])
@pytest.mark.parametrize("ar", ["1:1", "original", "free"])
async def test_square_crop_of_another_aspect_never_shapes_the_portrait_send(
    lib: Library, fit: str, ar: str
) -> None:
    """Cause B: a square, original or free crop saved for 4:3 stays out of the 3:4 variant."""
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")
    finish = {"fit": fit, "background": "white", "mat": None}
    edit = _recipe({"4:3": _crop(ar, 1.0)}, finish)

    _, variant = await lib.variant(replace(image, edit=edit), frame_info(mounting=0), "cover")

    assert _area(variant) == VARIANT_PORTRAIT
    assert _reads_upright(variant)


async def test_square_crop_of_the_portrait_aspect_still_fills_a_cover_send(lib: Library) -> None:
    """Cause B: with cover the crop's own shape is ignored, the frame's shape decides."""
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")
    edit = _recipe({"3:4": _crop("1:1")})

    _, variant = await lib.variant(replace(image, edit=edit), frame_info(mounting=0), "cover")

    assert _area(variant) == VARIANT_PORTRAIT


@pytest.mark.parametrize(
    ("crop", "expected"),
    [
        (_crop("free", 1.0), (1200, 1200)),
        (_crop("original"), (1067, 1600)),
    ],
)
async def test_contain_with_a_free_square_crop_is_what_the_editor_showed(
    lib: Library, crop: dict[str, Any], expected: tuple[int, int]
) -> None:
    """Cause B: contain with its own shape sends that shape, centred on the white background."""
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")
    finish = {"fit": "contain", "background": "white", "mat": None}
    edit = _recipe({"3:4": crop}, finish)

    _, variant = await lib.variant(replace(image, edit=edit), frame_info(mounting=0), "cover")

    width, height = _area(variant)
    assert (abs(width - expected[0]), abs(height - expected[1])) <= (1, 1)
    left, top, right, bottom = _box(variant)
    assert abs(left - (VARIANT_PORTRAIT[0] - right)) <= 1
    assert abs(top - (VARIANT_PORTRAIT[1] - bottom)) <= 1


@pytest.mark.parametrize(
    ("mounting", "shape"),
    [
        (0, VARIANT_PORTRAIT),
        (180, VARIANT_PORTRAIT),
        (90, VARIANT_LANDSCAPE),
        (270, VARIANT_LANDSCAPE),
    ],
)
async def test_variant_shape_follows_the_recorded_mounting(
    lib: Library, mounting: int, shape: tuple[int, int]
) -> None:
    """Cause C: the shape of the send is decided by the mounting recorded at render time."""
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")

    _, variant = await lib.variant(image, frame_info(mounting=mounting), "cover")

    assert Image.open(io.BytesIO(variant)).size == shape
    assert _area(variant) == shape


async def test_a_changed_mounting_renders_a_new_variant_instead_of_reusing_the_old_one(
    lib: Library,
) -> None:
    """Cause C: the cache key holds the mounting, so a turn never serves the old shape."""
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")

    sideways_key, sideways = await lib.variant(image, frame_info(mounting=270), "cover")
    upright_key, upright = await lib.variant(image, frame_info(mounting=0), "cover")

    assert sideways_key != upright_key
    assert Image.open(io.BytesIO(sideways)).size == VARIANT_LANDSCAPE
    assert Image.open(io.BytesIO(upright)).size == VARIANT_PORTRAIT


@pytest.mark.parametrize("mat_percent", [0.0, 5.0, 12.0])
async def test_cover_without_edit_fills_the_whole_portrait_canvas(
    lib: Library, mat_percent: float
) -> None:
    """Cause D: no mat means the picture area is the whole canvas, a mat takes an equal border."""
    image = await lib.add(_jpeg(_upright((2100, 2800))), title="portrait", source="upload")

    _, variant = await lib.variant(image, frame_info(mounting=0, mat_percent=mat_percent), "cover")

    border = round(mat_percent / 100 * VARIANT_PORTRAIT[0])
    expected = (VARIANT_PORTRAIT[0] - 2 * border, VARIANT_PORTRAIT[1] - 2 * border)
    assert _area(variant) == expected
    assert expected[0] < expected[1]


async def test_owner_report_portrait_on_portrait_frame(lib: Library) -> None:
    """Rebuilds the report of 2026-12-16: the renderer is right, the frame's mounting was not.

    The picture is a 1867 x 2800 portrait without an orientation tag. The delivery was rendered
    while the integration held mounting 270 for the frame: a 1600 x 1200 centre crop (a variant
    key of its own). The frame hangs in portrait and the mounting then read 0: the same picture
    renders 1200 x 1600 with the whole picture upright, which is what the manual resend showed.
    """
    image = await lib.add(_jpeg(_upright((1867, 2800))), title="portrait", source="upload")
    assert (image.width, image.height) == (1867, 2800)

    delivered_key, delivered = await lib.variant(image, frame_info(mounting=270), "cover")
    resent_key, resent = await lib.variant(image, frame_info(mounting=0), "cover")

    assert Image.open(io.BytesIO(delivered)).size == VARIANT_LANDSCAPE
    assert not _reads_upright(delivered)
    centre = Image.open(io.BytesIO(delivered)).convert("RGB").getpixel((800, 600))
    assert centre == pytest.approx(_MIDDLE, abs=8)
    # The cloud turns the 270 upload, so the frame's buffer is portrait but holds the crop.
    buffer = Image.open(io.BytesIO(cloud_copy(delivered, 270)))
    assert buffer.size == VARIANT_PORTRAIT
    assert resent_key != delivered_key
    assert Image.open(io.BytesIO(resent)).size == VARIANT_PORTRAIT
    assert _area(resent) == VARIANT_PORTRAIT
    assert _reads_upright(resent)
