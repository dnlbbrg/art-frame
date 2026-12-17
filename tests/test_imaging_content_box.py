"""Pale and dark pictures match their cloud copy, a variant keeps no caption of the original."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from PIL import Image, ImageEnhance
import pytest

from custom_components.artframe_studio.imaging_compare import matching_turn, same_image
from custom_components.artframe_studio.imaging_recipe import effective_recipe

from .test_imaging import _encode, _prep, _scene
from .test_imaging_recipe import recipe

STARTER_PHOTOS = Path(__file__).parents[1] / "custom_components" / "artframe_studio" / "starter"
OFF_WHITE = (250, 250, 247)


def _washed_out(photo: str, towards_white: float) -> Image.Image:
    image = Image.open(STARTER_PHOTOS / photo).convert("RGB")
    return Image.blend(image, Image.new("RGB", image.size, OFF_WHITE), towards_white)


def _darkened(photo: str, brightness: float) -> Image.Image:
    return ImageEnhance.Brightness(Image.open(STARTER_PHOTOS / photo).convert("RGB")).enhance(
        brightness
    )


@pytest.mark.parametrize("quality", [70, 75, 80, 85, 90, 95])
@pytest.mark.parametrize(
    "picture",
    [
        _washed_out("kitten.jpg", 0.7),
        _washed_out("beach-from-above.jpg", 0.8),
        _darkened("budapest-planter.jpg", 0.15),
        _darkened("kitten.jpg", 0.25),
    ],
    ids=["pale kitten", "pale beach", "dark budapest", "dark kitten"],
)
def test_pale_and_dark_pictures_match_their_cloud_copy(picture: Image.Image, quality: int) -> None:
    """JPEG noise must not move the content box of a low contrast picture between two encodings."""
    variant = _prep(_encode(picture, "JPEG", quality=95))
    copy = _encode(Image.open(BytesIO(variant)).convert("RGB"), "JPEG", quality=quality)
    assert same_image(variant, copy)
    assert matching_turn(variant, copy, 0) == 0


def test_different_pale_pictures_do_not_match() -> None:
    kitten = _prep(_encode(_washed_out("kitten.jpg", 0.7), "JPEG"))
    beach = _prep(_encode(_washed_out("beach-from-above.jpg", 0.7), "JPEG"))
    assert not same_image(kitten, beach)


@pytest.mark.parametrize("mounting", [0, 90])
@pytest.mark.parametrize("fit", ["cover", "contain"])
@pytest.mark.parametrize("background", ["blur", "#3366cc"])
def test_variant_keeps_no_jpeg_comment_of_the_original(
    mounting: int, fit: str, background: str
) -> None:
    """A caption in the original reaches the vendor's cloud through no fit or background."""
    original = _encode(_scene(), "JPEG", comment=b"SECRET Anna, Musterstr. 5")
    assert b"SECRET Anna" in original
    out = _prep(original, mounting=mounting, fit=fit, contain_background=background)
    assert b"SECRET Anna" not in out


def test_edited_variant_keeps_no_jpeg_comment_of_the_original() -> None:
    original = _encode(_scene(), "JPEG", comment=b"SECRET Anna, Musterstr. 5")
    edit = effective_recipe(recipe(finish={"fit": "contain", "mat": None}), "3:4")
    assert b"SECRET Anna" not in _prep(original, edit=edit)
