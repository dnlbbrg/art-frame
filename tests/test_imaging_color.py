"""Colour of a decoded picture: profiles, transparency and 16-bit grey reach every output right."""

from __future__ import annotations

from io import BytesIO
from typing import Any

from PIL import Image, ImageCms
import pytest

from custom_components.artframe_studio import imaging
from custom_components.artframe_studio.imaging import fit_intake, thumbnail
from custom_components.artframe_studio.imaging_color import needs_normalising, normalise
from custom_components.artframe_studio.imaging_variant import prepare_variant
from custom_components.artframe_studio.library_io import decode as library_decode

from .icc_profiles import cmyk_profile, expected_grey, grey_profile, matrix_profile

Rgb = tuple[int, int, int]


def _encode(image: Image.Image, fmt: str = "PNG", **kw: Any) -> bytes:
    out = BytesIO()
    image.save(out, fmt, **kw)
    return out.getvalue()


def _variant_pixel(data: bytes, point: tuple[int, int]) -> Rgb:
    """Render a cover variant and read one pixel (the picture is square, the centre stays put)."""
    out = prepare_variant(data, (1200, 1600), 0, (0.5, 0.5), "cover", "white", 0.0, {})
    return Image.open(BytesIO(out)).convert("RGB").getpixel(point)  # type: ignore[return-value]


def _thumb_pixel(data: bytes, fraction: tuple[float, float]) -> Rgb:
    thumb = Image.open(BytesIO(library_decode(data)[3])).convert("RGB")
    return thumb.getpixel((int(thumb.width * fraction[0]), int(thumb.height * fraction[1])))  # type: ignore[return-value]


def _near(actual: Rgb, expected: Rgb, tolerance: int = 6) -> bool:
    return all(abs(a - e) <= tolerance for a, e in zip(actual, expected, strict=True))


# Colour that came out in 0.1.7 (profile ignored) and the sRGB colour of the same pixel.
PROFILE_CASES = [
    ("p3", (60, 200, 60), (0, 205, 0)),
    ("p3", (200, 60, 50), (219, 37, 34)),
    ("adobe", (60, 200, 60), (0, 201, 37)),
]


@pytest.mark.parametrize(("profile", "pixel", "srgb"), PROFILE_CASES)
def test_embedded_rgb_profile_is_converted_to_srgb_in_variant_and_thumbnail(
    profile: str, pixel: Rgb, srgb: Rgb
) -> None:
    data = _encode(Image.new("RGB", (100, 100), pixel), icc_profile=matrix_profile(profile))
    assert _near(_variant_pixel(data, (600, 800)), srgb)
    assert _near(_thumb_pixel(data, (0.5, 0.5)), srgb)
    assert _near(normalise(Image.open(BytesIO(data))).getpixel((1, 1)), srgb, 1)  # type: ignore[arg-type]


def test_embedded_grey_profile_is_converted_to_srgb() -> None:
    data = _encode(Image.new("L", (60, 60), 128), icc_profile=grey_profile(1.8))
    # Gamma 1.8 is lighter than the 128 a plain conversion would keep.
    assert _near(_variant_pixel(data, (600, 800)), (146, 146, 146), 3)


def test_embedded_cmyk_profile_is_converted_to_srgb() -> None:
    data = _encode(
        Image.new("CMYK", (60, 60), (255, 0, 0, 0)), "JPEG", quality=95, icc_profile=cmyk_profile()
    )
    grey = expected_grey(100 * (1 - 1 / 6))
    assert _near(_variant_pixel(data, (600, 800)), (grey, grey, grey), 4)


def test_cmyk_jpeg_scaled_at_intake_is_srgb_without_the_cmyk_profile(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 150 * 150)
    data = _encode(
        Image.new("CMYK", (300, 300), (255, 0, 0, 0)),
        "JPEG",
        quality=95,
        icc_profile=cmyk_profile(),
    )
    stored, size = fit_intake(data)
    assert size == (150, 150)
    scaled = Image.open(BytesIO(stored))
    assert scaled.mode == "RGB"
    assert "icc_profile" not in scaled.info
    grey = expected_grey(100 * (1 - 1 / 6))
    assert _near(scaled.getpixel((75, 75)), (grey, grey, grey), 4)  # type: ignore[arg-type]


@pytest.mark.parametrize(
    "icc", [b"not a profile", cmyk_profile()], ids=["broken profile", "profile of another space"]
)
def test_unusable_profile_keeps_the_plain_conversion(icc: bytes) -> None:
    data = _encode(Image.new("RGB", (100, 100), (60, 200, 60)), icc_profile=icc)
    assert _near(_variant_pixel(data, (600, 800)), (60, 200, 60), 3)
    assert _near(_thumb_pixel(data, (0.5, 0.5)), (60, 200, 60), 3)


def test_srgb_profile_leaves_the_pixels_alone() -> None:
    icc = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
    image = Image.new("RGB", (8, 8), (60, 200, 60))
    image.info["icc_profile"] = icc
    assert normalise(image).getpixel((1, 1)) == (60, 200, 60)


def _drawing(mode: str, background: Any, ink: Any) -> Image.Image:
    """A transparent picture with an opaque black square in the middle."""
    image = Image.new(mode, (100, 100), background)
    image.paste(ink, (40, 40, 60, 60))
    return image


def _palette_with_transparency() -> bytes:
    image = Image.new("P", (100, 100), 0)
    image.putpalette([255, 0, 0, 0, 0, 0])  # index 0 red and transparent, index 1 black
    image.paste(1, (40, 40, 60, 60))
    return _encode(image, transparency=0)


def _gif_with_transparency() -> bytes:
    image = Image.new("P", (100, 100), 0)
    image.putpalette([255, 0, 0, 0, 0, 0])
    image.paste(1, (40, 40, 60, 60))
    return _encode(image, "GIF", transparency=0)


TRANSPARENT_DRAWINGS = {
    "rgba": lambda: _encode(_drawing("RGBA", (0, 0, 0, 0), (0, 0, 0, 255))),
    "rgba with hidden colour": lambda: _encode(_drawing("RGBA", (255, 0, 0, 0), (0, 0, 0, 255))),
    "la": lambda: _encode(_drawing("LA", (0, 0), (0, 255))),
    "palette with transparency": _palette_with_transparency,
    "gif with transparency": _gif_with_transparency,
    "webp": lambda: _encode(
        _drawing("RGBA", (255, 0, 0, 0), (0, 0, 0, 255)), "WEBP", lossless=True
    ),
}


@pytest.mark.parametrize("name", TRANSPARENT_DRAWINGS)
def test_transparent_drawing_is_flattened_onto_white_in_variant_and_thumbnail(name: str) -> None:
    """Black line art on transparency stays a black drawing on white, never an all black picture."""
    data = TRANSPARENT_DRAWINGS[name]()
    assert _variant_pixel(data, (20, 20)) == (255, 255, 255)
    assert _near(_variant_pixel(data, (600, 800)), (0, 0, 0), 4)
    assert _thumb_pixel(data, (0.05, 0.05)) == (255, 255, 255)
    assert _near(_thumb_pixel(data, (0.5, 0.5)), (0, 0, 0), 4)
    assert _near(normalise(Image.open(BytesIO(data))).getpixel((5, 5)), (255, 255, 255), 0)  # type: ignore[arg-type]


def test_half_transparent_pixels_blend_with_white() -> None:
    image = Image.new("RGBA", (4, 4), (0, 0, 0, 128))
    assert _near(normalise(image).getpixel((1, 1)), (127, 127, 127), 1)  # type: ignore[arg-type]


def test_shrinking_does_not_bleed_the_colour_hidden_under_transparency() -> None:
    image = _drawing("RGBA", (255, 0, 0, 0), (0, 0, 0, 255)).resize((1000, 1000))
    corner = normalise(image, 100).getpixel((2, 2))
    assert corner == (255, 255, 255)


@pytest.mark.parametrize("value", [8000, 32768, 60000])
def test_sixteen_bit_grey_is_scaled_not_clipped(value: int) -> None:
    data = _encode(Image.new("I;16", (100, 100), value))
    expected = round(value / 256)
    assert _near(_variant_pixel(data, (600, 800)), (expected,) * 3, 3)
    assert _near(_thumb_pixel(data, (0.5, 0.5)), (expected,) * 3, 3)
    assert normalise(Image.open(BytesIO(data))).getpixel((1, 1)) == (expected,) * 3


def test_thumbnail_function_applies_the_colour_conversions() -> None:
    data = _encode(Image.new("RGB", (100, 100), (60, 200, 60)), icc_profile=matrix_profile("p3"))
    out = Image.open(BytesIO(thumbnail(data))).convert("RGB")
    assert _near(out.getpixel((50, 50)), (0, 205, 0))  # type: ignore[arg-type]


@pytest.mark.parametrize(
    ("image", "needs"),
    [
        (Image.new("RGB", (2, 2)), False),
        (Image.new("L", (2, 2)), False),
        (Image.new("RGBA", (2, 2)), True),
        (Image.new("LA", (2, 2)), True),
        (Image.new("I;16", (2, 2)), True),
    ],
)
def test_pictures_that_need_normalising_are_told_by_their_header(
    image: Image.Image, needs: bool
) -> None:
    assert needs_normalising(image) is needs
