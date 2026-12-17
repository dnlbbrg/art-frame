"""Tests for the imaging pipeline."""

from __future__ import annotations

from io import BytesIO
import os
import random

from PIL import Image, ImageDraw
import pytest

from custom_components.artframe_studio.const import MAX_VARIANT_BYTES, VARIANT_PORTRAIT
from custom_components.artframe_studio.imaging import (
    InvalidImageError,
    fit_intake,
    proof_preview,
    thumbnail,
)
from custom_components.artframe_studio.imaging_compare import (
    dhash,
    matching_turn,
    same_image,
    shows_sent,
)
from custom_components.artframe_studio.imaging_variant import prepare_variant, variant_key


def _encode(image: Image.Image, fmt: str = "PNG", **kw: object) -> bytes:
    out = BytesIO()
    image.save(out, fmt, **kw)
    return out.getvalue()


def _scene(size: tuple[int, int] = (800, 600)) -> Image.Image:
    image = Image.new("RGB", size, (30, 90, 160))
    draw = ImageDraw.Draw(image)
    draw.ellipse((size[0] // 8, size[1] // 8, size[0] // 2, size[1] // 2), fill=(240, 200, 20))
    draw.rectangle((size[0] // 2, size[1] // 2, size[0] - 20, size[1] - 20), fill=(200, 30, 30))
    return image


def _prep(data: bytes, **over: object) -> bytes:
    args: dict[str, object] = {
        "target": VARIANT_PORTRAIT,
        "mounting": 0,
        "focal": (0.5, 0.5),
        "fit": "cover",
        "contain_background": "blur",
        "mat_percent": 0.0,
        "adjustments": {},
    }
    args.update(over)
    return prepare_variant(data, **args)  # type: ignore[arg-type]


def test_cover_crop_respects_focal() -> None:
    src = Image.new("RGB", (3000, 1000), (0, 0, 255))
    ImageDraw.Draw(src).rectangle((0, 0, 999, 999), fill=(255, 0, 0))
    data = _encode(src)
    left = Image.open(BytesIO(_prep(data, focal=(0.1, 0.5))))
    right = Image.open(BytesIO(_prep(data, focal=(0.9, 0.5))))
    assert left.size == VARIANT_PORTRAIT
    assert left.getpixel((600, 800))[0] > 200
    assert right.getpixel((600, 800))[2] > 200


def test_contain_blur_background_dimensions() -> None:
    data = _encode(_scene((1600, 400)))
    out = Image.open(BytesIO(_prep(data, fit="contain")))
    assert out.size == VARIANT_PORTRAIT
    # blurred band above the picture is not plain black
    assert out.getpixel((600, 100)) != (0, 0, 0)
    black = Image.open(BytesIO(_prep(data, fit="contain", contain_background="black")))
    assert black.getpixel((600, 50))[0] < 10


@pytest.mark.parametrize("mounting", [0, 180])
def test_mounting_upright_and_upside_down(mounting: int) -> None:
    src = Image.new("RGB", (1200, 1600), (255, 255, 255))
    ImageDraw.Draw(src).rectangle((0, 0, 1199, 399), fill=(255, 0, 0))  # red top band
    out = Image.open(BytesIO(_prep(_encode(src), mounting=mounting)))
    assert out.size == VARIANT_PORTRAIT
    red_y, white_y = (100, 1500) if mounting == 0 else (1500, 100)
    assert out.getpixel((600, red_y))[0] > 200 and out.getpixel((600, red_y))[1] < 80
    assert out.getpixel((600, white_y))[1] > 200


@pytest.mark.parametrize(("mounting", "red_x", "white_x"), [(90, 100, 1100), (270, 1100, 100)])
def test_mounting_sideways_direction(mounting: int, red_x: int, white_x: int) -> None:
    # Frame turned clockwise by `mounting`: the image top ends up on the left for 90.
    src = Image.new("RGB", (1600, 1200), (255, 255, 255))
    ImageDraw.Draw(src).rectangle((0, 0, 1599, 399), fill=(255, 0, 0))  # red top band
    out = Image.open(BytesIO(_prep(_encode(src), mounting=mounting)))
    assert out.size == VARIANT_PORTRAIT
    red = out.getpixel((red_x, 800))
    white = out.getpixel((white_x, 800))
    assert red[0] > 200 and red[1] < 80
    assert white[1] > 200


def test_exif_orientation_is_applied() -> None:
    src = Image.new("RGB", (1600, 1200), (255, 255, 255))
    ImageDraw.Draw(src).rectangle((0, 0, 1599, 399), fill=(255, 0, 0))  # red top band
    exif = Image.Exif()
    exif[0x0112] = 6  # display rotated 90 degrees clockwise: stored top ends up on the right
    out = Image.open(BytesIO(_prep(_encode(src, "JPEG", exif=exif))))
    right = out.getpixel((1100, 800))
    left = out.getpixel((100, 800))
    assert right[0] > 200 and right[1] < 80
    assert left[1] > 200


def test_mat_margin_and_color() -> None:
    data = _encode(Image.new("RGB", (1200, 1600), (0, 0, 255)))
    white = Image.open(BytesIO(_prep(data, mat_percent=10.0)))
    assert white.getpixel((10, 10))[0] > 240
    assert white.getpixel((600, 800))[2] > 200 and white.getpixel((600, 800))[0] < 40
    # the fit background colours only the picture area of a fitted picture, never the mat
    black = Image.open(BytesIO(_prep(data, mat_percent=10.0, contain_background="#000000")))
    assert black.getpixel((20, 20)) == (255, 255, 255)
    green = Image.open(
        BytesIO(
            _prep(
                _encode(Image.new("RGB", (1600, 400), (0, 0, 255))),
                fit="contain",
                contain_background="#00ff00",
            )
        )
    )
    assert green.getpixel((600, 10))[1] > 200 and green.getpixel((600, 10))[0] < 60


def test_mat_is_white_around_a_fitted_picture_on_any_background() -> None:
    wide = _encode(Image.new("RGB", (1600, 400), (0, 0, 255)))
    for background in ("#000000", "#00ff00", "blur"):
        out = Image.open(
            BytesIO(_prep(wide, fit="contain", contain_background=background, mat_percent=10.0))
        )
        assert out.getpixel((20, 20)) == (255, 255, 255), background
        assert out.getpixel((600, 20)) == (255, 255, 255), background
        # inside the mat the background shows above the fitted picture
        assert out.getpixel((600, 200)) != (255, 255, 255), background


def test_mat_is_an_equal_border_of_the_shorter_side_without_an_edit() -> None:
    data = _encode(Image.new("RGB", (1200, 1600), (0, 0, 255)))
    out = Image.open(BytesIO(_prep(data, mat_percent=20.0)))
    # 20 % of 1200 px is 240 px on every side, not 320 px above and below
    assert out.getpixel((600, 250))[0] < 60  # type: ignore[index]
    assert out.getpixel((600, 230)) == (255, 255, 255)
    assert out.getpixel((250, 800))[0] < 60  # type: ignore[index]
    assert out.getpixel((230, 800)) == (255, 255, 255)


def test_brightness_adjustment_lightens() -> None:
    data = _encode(Image.new("RGB", (1200, 1600), (100, 100, 100)))
    plain = Image.open(BytesIO(_prep(data, adjustments={"brightness": 1.0})))
    bright = Image.open(BytesIO(_prep(data, adjustments={"brightness": 1.5})))
    assert bright.getpixel((600, 800))[0] > plain.getpixel((600, 800))[0] + 30


def test_variant_under_650kb() -> None:
    noise = Image.frombytes("RGB", (4000, 3000), os.urandom(4000 * 3000 * 3))
    out = _prep(_encode(noise, "JPEG", quality=95))
    assert len(out) <= MAX_VARIANT_BYTES
    assert Image.open(BytesIO(out)).size == VARIANT_PORTRAIT


def test_dhash_matches_recompressed_copy() -> None:
    data = _encode(_scene(), "PNG")
    copy = _encode(Image.open(BytesIO(_encode(_scene(), "JPEG", quality=60))), "JPEG", quality=60)
    assert (dhash(data) ^ dhash(copy)).bit_count() <= 6
    assert same_image(data, copy)


def test_dhash_differs_for_other_image() -> None:
    a = _encode(_scene())
    other = Image.new("RGB", (800, 600), (0, 0, 0))
    ImageDraw.Draw(other).rectangle((0, 0, 400, 100), fill=(255, 255, 255))
    ImageDraw.Draw(other).rectangle((100, 300, 700, 340), fill=(255, 255, 255))
    b = _encode(other)
    assert not same_image(a, b)


def test_same_image_ignores_pixel_size() -> None:
    assert same_image(_encode(_scene()), _encode(_scene((400, 300))))


@pytest.mark.parametrize("size", [(4000, 800), (300, 300), (800, 4000)])
@pytest.mark.parametrize("fit", ["cover", "contain"])
def test_extreme_aspect_and_tiny_images(size: tuple[int, int], fit: str) -> None:
    out = Image.open(BytesIO(_prep(_encode(_scene(size)), fit=fit)))
    assert out.size == VARIANT_PORTRAIT


def test_rejects_oversize_and_garbage(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(InvalidImageError):
        fit_intake(b"not an image")
    with pytest.raises(InvalidImageError):
        fit_intake(b"")
    data = _encode(_scene())
    assert fit_intake(data) == (data, None)
    monkeypatch.setattr("custom_components.artframe_studio.imaging.MAX_UPLOAD_PIXELS", 1000)
    with pytest.raises(InvalidImageError):
        fit_intake(data)
    monkeypatch.setattr("custom_components.artframe_studio.imaging.MAX_UPLOAD_BYTES", 10)
    with pytest.raises(InvalidImageError):
        fit_intake(data)


def test_variant_key_changes_with_each_input() -> None:
    base = ("a" * 64, (1200, 1600), 0, (0.5, 0.5), "cover", "blur", 0.0, {"brightness": 1.0}, "m")
    key = variant_key(*base)
    assert key == variant_key(*base)
    values = [
        "b" * 64,
        (1600, 1200),
        90,
        (0.4, 0.5),
        "contain",
        "black",
        5.0,
        {"brightness": 1.2},
        "n",
    ]
    changed = [(*base[:i], v, *base[i + 1 :]) for i, v in enumerate(values)]
    keys = {variant_key(*c) for c in changed}
    assert len(keys) == len(changed)
    assert key not in keys


def test_proof_preview_uses_six_colours() -> None:
    out = Image.open(BytesIO(proof_preview(_prep(_encode(_scene())))))
    assert out.format == "PNG"
    assert len(out.convert("RGB").getcolors(maxcolors=100)) <= 6


def test_thumbnail_is_webp_and_bounded() -> None:
    out = Image.open(BytesIO(thumbnail(_encode(_scene((2000, 1000))))))
    assert out.format == "WEBP"
    assert max(out.size) == 480


def _cloud_copy(image: Image.Image) -> bytes:
    """What the cloud stores: 1200 x 1600 JPEG, a landscape upload turned 90 degrees clockwise."""
    if image.width > image.height:
        image = image.rotate(-90, expand=True)
    return _encode(image.resize((1200, 1600)), "JPEG", quality=90)


def test_same_image_after_cloud_reencode_portrait() -> None:
    sent = _scene((300, 400))
    assert same_image(_encode(sent), _cloud_copy(sent))
    assert same_image(_cloud_copy(sent), _encode(sent))


def test_same_image_after_cloud_reencode_landscape_rotated() -> None:
    sent = _scene((1600, 1200))
    assert same_image(_encode(sent), _cloud_copy(sent))


def test_same_image_rejects_other_picture() -> None:
    other = Image.new("RGB", (1600, 1200), (0, 0, 0))
    ImageDraw.Draw(other).rectangle((0, 0, 800, 200), fill=(255, 255, 255))
    ImageDraw.Draw(other).rectangle((200, 600, 1400, 680), fill=(255, 255, 255))
    assert not same_image(_encode(_scene((1600, 1200))), _cloud_copy(other))
    # A landscape variant against the unrotated copy is another picture too.
    sent = _scene((1600, 1200))
    assert not same_image(_encode(sent), _encode(sent.resize((1200, 1600))))


def test_variant_carries_no_exif_of_the_original() -> None:
    """GPS, camera and owner tags of the upload never reach the vendor's cloud."""
    exif = Image.Exif()
    exif[0x010F] = "TestCam Maker"  # Make
    exif[0x013B] = "Jane Example"  # Artist
    exif[0x8298] = "Copyright Jane Example"
    gps = exif.get_ifd(0x8825)
    gps[1] = "N"
    gps[2] = (52.0, 31.0, 12.0)
    original = _encode(_scene(), "JPEG", exif=exif)
    assert b"Jane Example" in original
    out = _prep(original)
    assert len(Image.open(BytesIO(out)).getexif()) == 0
    assert b"Jane Example" not in out
    assert b"TestCam" not in out
    assert b"Exif\x00\x00" not in out


@pytest.mark.parametrize("mounting", [0, 90, 180, 270])
def test_shows_sent_turns_the_frame_copy_upright(mounting: int) -> None:
    """The cloud stores an upload turned counter-clockwise by the mounting (90: a quarter left)."""
    sent = _scene((1600, 1200)) if mounting in (90, 270) else _scene((600, 800))
    stored = sent.rotate(mounting, expand=True)
    assert shows_sent(_encode(sent), _encode(stored), mounting)


def test_shows_sent_rejects_other_picture_at_90() -> None:
    sent, other = _scene((1600, 1200)), _scene((1600, 1200)).rotate(180)
    assert not shows_sent(_encode(sent), _encode(other.rotate(90, expand=True)), 90)


def test_matching_turn_prefers_the_configured_mounting() -> None:
    sent = _scene((600, 800))
    assert matching_turn(_encode(sent), _encode(sent), 0) == 0


@pytest.mark.parametrize(("configured", "measured"), [(0, 180), (180, 0), (90, 270), (270, 90)])
def test_matching_turn_finds_a_half_turn_mismatch(configured: int, measured: int) -> None:
    sent = _scene((1600, 1200)) if configured in (90, 270) else _scene((600, 800))
    stored = sent.rotate(measured, expand=True)
    assert not shows_sent(_encode(sent), _encode(stored), configured)
    assert matching_turn(_encode(sent), _encode(stored), configured) == measured


@pytest.mark.parametrize("shape", [(1200, 1600), (1600, 1200)])
@pytest.mark.parametrize("configured", [0, 90, 180, 270])
@pytest.mark.parametrize("measured", [0, 90, 180, 270])
def test_matching_turn_recognises_every_quarter_turn_mismatch(
    shape: tuple[int, int], configured: int, measured: int
) -> None:
    """Whatever the app's mounting, our own picture is recognised.

    Turning into the cloud's portrait shape (_cloud_frame) makes neighbouring quarter turns
    compare alike, so the turn returned can differ from ``measured`` by a quarter; only the
    warning's angle depends on it, never whether the delivery counts as shown.
    """
    sent = Image.new("RGB", shape, (20, 20, 20))
    draw = ImageDraw.Draw(sent)
    draw.rectangle((0, 0, 1000, 250), fill=(240, 240, 240))
    draw.rectangle((100, 500, 400, 1150), fill=(220, 40, 40))
    draw.ellipse((800, 700, 1150, 1150), fill=(40, 200, 90))
    stored = _encode(sent.rotate(measured, expand=True))
    turn = matching_turn(_encode(sent), stored, configured)
    assert turn is not None
    assert shows_sent(_encode(sent), stored, turn)


def test_matching_turn_rejects_other_picture() -> None:
    other = Image.new("RGB", (1600, 1200), (0, 0, 0))
    ImageDraw.Draw(other).rectangle((0, 0, 800, 200), fill=(255, 255, 255))
    ImageDraw.Draw(other).rectangle((200, 600, 1400, 680), fill=(255, 255, 255))
    assert matching_turn(_encode(_scene((1600, 1200))), _cloud_copy(other), 90) is None


def _panorama(seed: int) -> bytes:
    """A 4000 x 500 strip of random coloured blocks."""
    rng = random.Random(seed)
    image = Image.new("RGB", (4000, 500))
    draw = ImageDraw.Draw(image)
    for x in range(0, 4000, 250):
        for y in range(0, 500, 125):
            color = tuple(rng.randrange(256) for _ in range(3))
            draw.rectangle((x, y, x + 249, y + 124), fill=color)
    return _encode(image, "JPEG", quality=92)


def _contain_variant(panorama: bytes, background: str, mounting: int = 0) -> bytes:
    return prepare_variant(
        panorama, (1200, 1600), mounting, (0.5, 0.5), "contain", background, 0.0, {}
    )


@pytest.mark.parametrize("background", ["black", "white"])
def test_contain_panoramas_on_flat_background_never_match(background: str) -> None:
    """The bars of a contain fit must not make two different strips look alike."""
    variants = [_contain_variant(_panorama(seed), background) for seed in range(30)]
    clashes = [
        (i, j)
        for i, a in enumerate(variants)
        for j, b in enumerate(variants)
        if i < j and same_image(a, b)
    ]
    assert clashes == []


@pytest.mark.parametrize("mounting", [0, 90, 180, 270])
@pytest.mark.parametrize("background", ["black", "white"])
def test_contain_panorama_matches_its_own_cloud_copy(background: str, mounting: int) -> None:
    variant = _contain_variant(_panorama(3), background, mounting)
    copy = _encode(Image.open(BytesIO(variant)).convert("RGB"), "JPEG", quality=70)
    assert same_image(variant, copy)
