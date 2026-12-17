"""What an upload is stored as: size, format, orientation, colour, thumbnail and look."""

from __future__ import annotations

import io
import random

from PIL import Image, ImageCms, ImageDraw, ImageOps, JpegImagePlugin
import pytest

from custom_components.artframe_studio.imaging import InvalidImageError
from custom_components.artframe_studio.imaging_color import normalise
from custom_components.artframe_studio.library_intake import (
    PHOTO_EDGE,
    look_distance,
    look_of,
    optimise_original,
    prepare_upload,
)
from tests.icc_profiles import matrix_profile
from tests.photo_support import encode, exif_of, jpeg, picture

GPS = ("N", (52.0, 1.0, 48.0), "E", (8.0, 31.0, 57.0))


def _open(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


def _noise(size: tuple[int, int], seed: int = 1) -> Image.Image:
    """Return pixel noise: a photo that compresses badly (more than 0.15 bytes per pixel)."""
    rng = random.Random(seed)
    return Image.frombytes("RGB", size, rng.randbytes(size[0] * size[1] * 3))


def _mean_difference(a: Image.Image, b: Image.Image) -> float:
    """Return how far two pictures differ on a 32 pixel copy (0 to 255)."""
    a, b = (i.convert("RGB").resize((32, 32), Image.Resampling.BOX) for i in (a, b))
    pairs = zip(a.tobytes(), b.tobytes(), strict=True)
    return sum(abs(x - y) for x, y in pairs) / (32 * 32 * 3)


def test_photo_over_2400_is_reduced_to_2400_long_edge_at_quality_88() -> None:
    prepared = prepare_upload(jpeg((3200, 2400)))
    stored = _open(prepared.data)
    assert (prepared.ext, stored.format) == ("jpg", "JPEG")
    assert stored.size == (prepared.width, prepared.height) == (PHOTO_EDGE, 1800)
    assert stored.quantization[0][0] == 4  # the luminance table of quality 88 (95 gives 2)
    assert JpegImagePlugin.get_sampling(stored) == 2  # 4:2:0
    assert not prepared.kept


@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
@pytest.mark.parametrize("size", [(1, 5000), (5000, 1)])
def test_hairline_picture_keeps_one_pixel_on_its_short_edge(
    fmt: str, size: tuple[int, int]
) -> None:
    """A picture one pixel wide and over 4800 long would round its short edge to zero."""
    prepared = prepare_upload(encode(_noise(size), fmt))
    assert max(prepared.width, prepared.height) == PHOTO_EDGE
    assert min(prepared.width, prepared.height) == 1
    assert _open(prepared.data).size == (prepared.width, prepared.height)


def test_photo_is_never_upscaled() -> None:
    prepared = prepare_upload(encode(_noise((900, 700)), "JPEG", quality=98))
    assert (prepared.width, prepared.height) == (900, 700)
    assert not prepared.kept  # fat, so it was re-encoded, and still not enlarged


def test_portrait_photo_with_exif_orientation_is_stored_upright_without_orientation_tag() -> None:
    """A phone photo stored as 2800 by 2100 pixels with orientation 6 stays a portrait."""
    raw = jpeg((2800, 2100), exif=exif_of(orientation=6))
    prepared = prepare_upload(raw)
    stored = _open(prepared.data)
    assert (prepared.width, prepared.height) == (1800, 2400)
    assert stored.size == (1800, 2400)
    assert 0x0112 not in stored.getexif()
    shown = ImageOps.exif_transpose(_open(raw))
    assert _mean_difference(stored, shown) < 6  # the pixels are turned, not only the numbers


def test_lean_jpeg_within_2400_is_kept_byte_for_byte() -> None:
    # Lean (0.14 bytes per pixel) yet a re-encode at quality 88 would save more than 10 %.
    raw = encode(picture((1200, 900), grid=6), "JPEG", quality=95, subsampling=0, optimize=False)
    assert len(raw) / (1200 * 900) <= 0.15  # lean by the rule of the spec
    prepared = prepare_upload(raw)
    assert (prepared.kept, prepared.data, prepared.ext) == (True, raw, "jpg")
    assert optimise_original(raw) == (raw, "jpg", 1200, 900, True)


def test_reencode_saving_under_ten_percent_keeps_received_bytes() -> None:
    raw = encode(_noise((400, 300)), "JPEG", quality=85)
    assert len(raw) / (400 * 300) > 0.15  # not lean, so only the saving rule can keep it
    prepared = prepare_upload(raw)
    assert (prepared.kept, prepared.data) == (True, raw)


def test_jpeg_with_gps_is_never_kept_as_received() -> None:
    raw = jpeg((1200, 900), quality=30, exif=exif_of(taken="2026:06:27 14:32:05", gps=GPS))
    prepared = prepare_upload(raw)
    assert prepared.gps == pytest.approx((52.03, 8.5325))  # the facts were read before
    assert not prepared.kept
    assert prepared.data != raw
    assert not _open(prepared.data).getexif().get_ifd(0x8825)
    assert 0x0112 not in _open(prepared.data).getexif()


def test_png_with_transparency_stays_lossless() -> None:
    sticker = picture((300, 200)).convert("RGBA")
    sticker.putalpha(Image.linear_gradient("L").resize((300, 200)))
    raw = encode(sticker, "PNG")
    kept = prepare_upload(raw)
    assert (kept.kept, kept.data, kept.ext) == (True, raw, "png")
    large = picture((3000, 2000)).convert("RGBA")
    large.putalpha(Image.linear_gradient("L").resize((3000, 2000)))
    reduced = prepare_upload(encode(large, "PNG"))
    stored = _open(reduced.data)
    assert (reduced.ext, stored.format, stored.mode, stored.size) == (
        "png",
        "PNG",
        "RGBA",
        (2400, 1600),
    )
    assert stored.getchannel("A").getextrema()[0] < 255  # the transparency survived


def test_few_colour_graphic_stays_lossless_and_large_graphic_becomes_png() -> None:
    chart = Image.new("RGB", (500, 500), (255, 255, 255))
    ImageDraw.Draw(chart).rectangle((50, 50, 300, 300), fill=(10, 20, 200))
    raw = encode(chart, "PNG")
    assert prepare_upload(raw).data == raw
    big = Image.new("RGB", (3000, 2500), (255, 255, 255))
    ImageDraw.Draw(big).ellipse((50, 50, 2000, 2000), fill=(10, 20, 200))
    prepared = prepare_upload(encode(big, "JPEG", quality=95))  # a graphic in a JPEG
    assert (prepared.ext, _open(prepared.data).format) == ("png", "PNG")
    assert (prepared.width, prepared.height) == (2400, 2000)


def test_grey_photo_is_not_taken_for_a_graphic() -> None:
    """A grey picture has at most 256 levels, far below the colour limit of a graphic."""
    prepared = prepare_upload(encode(picture((3000, 2000)).convert("L"), "JPEG"))
    assert (prepared.ext, _open(prepared.data).format) == ("jpg", "JPEG")


def test_bmp_photo_becomes_jpeg() -> None:
    prepared = prepare_upload(encode(picture((600, 400)), "BMP"))
    assert (prepared.ext, _open(prepared.data).format) == ("jpg", "JPEG")
    assert not prepared.kept


def test_mpo_becomes_jpeg() -> None:
    raw = encode(_noise((500, 400)), "MPO", save_all=True, append_images=[_noise((500, 400), 2)])
    assert _open(raw).format == "MPO"
    prepared = prepare_upload(raw)
    assert (prepared.ext, _open(prepared.data).format) == ("jpg", "JPEG")


def test_display_p3_profile_is_converted_to_srgb() -> None:
    raw = encode(picture((400, 300)), "JPEG", icc_profile=matrix_profile("p3"))
    stored = _open(prepare_upload(raw).data)
    assert _mean_difference(stored, normalise(_open(raw))) < 3
    assert _mean_difference(stored, _open(raw)) > 5  # the profile was not simply dropped
    profile = ImageCms.ImageCmsProfile(io.BytesIO(stored.info["icc_profile"]))
    assert "sRGB" in ImageCms.getProfileDescription(profile)


def test_srgb_profile_is_embedded_unchanged() -> None:
    # A profile that calls itself sRGB (its bytes differ from the standard one): never replaced.
    srgb = matrix_profile("p3").replace(b"test profile", b"sRGB profile")
    assert b"sRGB profile" in srgb
    raw = encode(_noise((300, 200)), "JPEG", quality=98, icc_profile=srgb)
    assert _open(prepare_upload(raw).data).info["icc_profile"] == srgb


def test_a_profile_that_cannot_be_read_is_kept_and_the_picture_stored(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def refuse(_profile: object) -> str:
        raise ImageCms.PyCMSError("no colour management")

    monkeypatch.setattr(ImageCms, "getProfileDescription", refuse)
    profile = matrix_profile("p3")
    raw = encode(_noise((300, 200)), "JPEG", quality=98, icc_profile=profile)
    stored = _open(prepare_upload(raw).data)
    assert stored.info["icc_profile"] == profile


def test_a_picture_without_a_profile_is_stored_without_one() -> None:
    assert "icc_profile" not in _open(prepare_upload(jpeg((3200, 2400))).data).info


def test_look_is_64_hex_digits_and_a_flat_picture_has_none() -> None:
    look = look_of(picture((600, 400)))
    assert look is not None
    assert len(look) == 64
    assert int(look, 16) >= 0
    assert look == look.lower()
    assert look_of(Image.new("RGB", (300, 300), (5, 5, 5))) is None
    assert look_of(Image.new("RGB", (300, 300), (250, 250, 250))) is None


def test_look_of_a_recompressed_smaller_copy_is_within_three_bits() -> None:
    original = picture((1600, 1200), seed=4, grid=64)  # detailed, so a plain sampling would differ
    copy = _open(encode(original.resize((900, 675), Image.Resampling.LANCZOS), "JPEG", quality=70))
    first, second = look_of(original), look_of(copy)
    assert first is not None
    assert second is not None
    assert look_distance(first, second) <= 3
    other = look_of(picture((1600, 1200), seed=5, grid=64))
    assert other is not None
    assert look_distance(first, other) > 40


def test_thumbnail_and_look_belong_to_the_stored_upright_picture() -> None:
    prepared = prepare_upload(jpeg((2800, 2100), exif=exif_of(orientation=6)))
    thumb = _open(prepared.thumb)
    assert (thumb.format, max(thumb.size)) == ("WEBP", 480)
    assert thumb.height > thumb.width  # a portrait stays a portrait
    stored = look_of(_open(prepared.data))
    assert prepared.look is not None
    assert stored is not None
    assert look_distance(prepared.look, stored) <= 3


def test_unreadable_bytes_raise_invalid_image() -> None:
    with pytest.raises(InvalidImageError):
        prepare_upload(b"not an image")


def _blocks(size: tuple[int, int]) -> Image.Image:
    """Return a picture of many colours in flat blocks: not a graphic, yet a PNG beats a JPEG."""
    cells = Image.new("RGB", (size[0] // 12, size[1] // 10))
    cells.putdata(
        [(x % 256, y % 256, 128) for y in range(cells.height) for x in range(cells.width)]
    )
    return cells.resize(size, Image.Resampling.NEAREST)


def test_a_reduced_picture_is_stored_as_the_smaller_of_jpeg_and_png() -> None:
    """Seen failing with the PNG candidate removed from ``_optimise``."""
    raw = encode(_blocks((3000, 2400)), "PNG")
    prepared = prepare_upload(raw)
    assert (prepared.ext, _open(prepared.data).format) == ("png", "PNG")
    assert (prepared.width, prepared.height) == (2400, 1920)
    jpeg_size = len(encode(_open(prepared.data), "JPEG", quality=88, subsampling=2, optimize=True))
    assert len(prepared.data) < jpeg_size
    # A photo is never smaller as a PNG: it stays a JPEG.
    assert prepare_upload(jpeg((3200, 2400))).ext == "jpg"


@pytest.mark.parametrize("fmt", ["GIF", "WEBP"])
@pytest.mark.parametrize("size", [(600, 400), (2600, 300)])
def test_an_animated_picture_stays_as_received(fmt: str, size: tuple[int, int]) -> None:
    """Seen failing with the ``animated`` check removed (one frame, a PNG or a JPEG remained)."""
    frames = [_noise(size, 1), _noise(size, 2)]
    options = {"lossless": True} if fmt == "WEBP" else {}
    raw = encode(frames[0], fmt, save_all=True, append_images=frames[1:], **options)
    assert getattr(_open(raw), "is_animated", False)
    prepared = prepare_upload(raw)
    assert (prepared.data, prepared.kept, prepared.ext) == (raw, True, fmt.lower())


def test_a_profile_that_only_mentions_srgb_is_converted_and_replaced() -> None:
    """Seen failing with the substring test of ``_embedded_profile`` (P3 pixels, P3 profile)."""
    profile = matrix_profile("p3").replace(b"test profile", b"P3 with sRGB")
    assert b"P3 with sRGB" in profile
    raw = encode(picture((400, 300)), "JPEG", icc_profile=profile)
    stored = _open(prepare_upload(raw).data)
    assert _mean_difference(stored, normalise(_open(raw))) < 3
    embedded = ImageCms.ImageCmsProfile(io.BytesIO(stored.info["icc_profile"]))
    assert ImageCms.getProfileDescription(embedded).startswith("sRGB")
