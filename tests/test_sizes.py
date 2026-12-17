"""File size limits, one test per stage boundary."""

from __future__ import annotations

from io import BytesIO
import os
import struct
from typing import Any
from unittest.mock import patch
import zlib

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from PIL import Image
import pytest

from custom_components.artframe_studio import imaging, imaging_variant
from custom_components.artframe_studio.const import (
    BACKUP_WARN_BYTES,
    DISK_RESERVE_BYTES,
    DOMAIN,
    MAX_UPLOAD_BYTES,
    MAX_VARIANT_BYTES,
    STORAGE_WARN_FREE_BYTES,
)
from custom_components.artframe_studio.imaging import InvalidImageError, fit_intake
from custom_components.artframe_studio.imaging_variant import (
    VariantTooLargeError,
    _encode_within_budget,
    prepare_variant,
)
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import DiskFullError
from tests.sizes_support import _free, _jpeg, _png, lib

__all__ = ["lib"]


def _png_header(width: int, height: int) -> bytes:
    def chunk(kind: bytes, body: bytes) -> bytes:
        crc = zlib.crc32(kind + body) & 0xFFFFFFFF
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", b"") + chunk(b"IEND", b"")


def _noise(size: tuple[int, int]) -> Image.Image:
    return Image.frombytes("RGB", size, os.urandom(size[0] * size[1] * 3))


def _code(call: Any, *args: Any) -> InvalidImageError:
    with pytest.raises(InvalidImageError) as err:
        call(*args)
    return err.value


# ------------------------------------------------- intake


def test_fit_intake_bytes_limit_plus_one_names_the_size() -> None:
    err = _code(fit_intake, bytes(MAX_UPLOAD_BYTES + 1))
    assert (err.code, err.details) == ("too_large", {"size_bytes": MAX_UPLOAD_BYTES + 1})


def test_fit_intake_jpeg_pixels_exactly_limit_is_kept(monkeypatch: pytest.MonkeyPatch) -> None:
    data = _jpeg()
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300)
    assert fit_intake(data) == (data, None)


def test_fit_intake_jpeg_pixels_limit_plus_one_is_scaled(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    data, scaled = fit_intake(_jpeg())
    assert scaled == (200, 150)
    with Image.open(BytesIO(data)) as out:
        assert (out.format, out.size) == ("JPEG", (200, 150))


def test_fit_intake_jpeg_scaled_is_turned_upright(monkeypatch: pytest.MonkeyPatch) -> None:
    exif = Image.Exif()
    exif[0x0112] = 6  # stored landscape, shown portrait
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    data, scaled = fit_intake(_jpeg(exif=exif))
    assert scaled == (150, 200)
    with Image.open(BytesIO(data)) as out:
        assert out.size == (150, 200)
        assert out.getexif().get(0x0112) in (None, 1)


def test_fit_intake_jpeg_too_large_even_at_one_eighth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 10)
    err = _code(fit_intake, _jpeg())
    assert (err.code, err.details) == ("too_many_pixels", {"megapixels": 1})


def test_fit_intake_png_pixels_limit_plus_one_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    err = _code(fit_intake, _png())
    assert (err.code, err.details) == ("too_many_pixels", {"megapixels": 1})


def test_fit_intake_real_pixel_limit_names_megapixels() -> None:
    err = _code(fit_intake, _png_header(8000, 10001))
    assert (err.code, err.details) == ("too_many_pixels", {"megapixels": 81})
    assert _code(fit_intake, _png_header(8000, 10000)).code == "invalid_image"


def test_fit_intake_decompression_bomb_reports_too_many_pixels() -> None:
    err = _code(fit_intake, _png_header(14000, 14000))
    assert (err.code, err.details) == ("too_many_pixels", {"megapixels": 196})


def test_fit_intake_bomb_ceiling_both_sides() -> None:
    ceiling = 2 * Image.MAX_IMAGE_PIXELS  # 178,956,970 = 10 x 17,895,697
    assert ceiling == 10 * 17_895_697
    at = _code(fit_intake, _png_header(10, 17_895_697))
    over = _code(fit_intake, _png_header(10, 17_895_698))
    assert (at.code, at.details) == ("too_many_pixels", {"megapixels": 179})
    assert (over.code, over.details) == ("too_many_pixels", {"megapixels": 179})


def test_fit_intake_does_not_touch_pillow_global(monkeypatch: pytest.MonkeyPatch) -> None:
    before = Image.MAX_IMAGE_PIXELS
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 10)
    for data in (_jpeg(), _png(), _png_header(14000, 14000)):
        with pytest.raises(InvalidImageError):
            fit_intake(data)
    assert before == Image.MAX_IMAGE_PIXELS


def test_fit_intake_unsupported_format_names_it() -> None:
    out = BytesIO()
    Image.new("RGB", (20, 20)).save(out, "TIFF")
    err = _code(fit_intake, out.getvalue())
    assert (err.code, err.details) == ("unsupported_format", {"format": "TIFF"})


def test_fit_intake_truncated_is_invalid_image() -> None:
    data = _jpeg()
    assert _code(fit_intake, data[: len(data) // 2]).code == "invalid_image"


# ------------------------------------------------- variant


def _q92(canvas: Image.Image) -> bytes:
    out = BytesIO()
    canvas.save(out, "JPEG", quality=92, optimize=True)
    return out.getvalue()


def test_encode_within_budget_exactly_budget_keeps_q92(monkeypatch: pytest.MonkeyPatch) -> None:
    canvas = Image.linear_gradient("L").resize((1200, 1600)).convert("RGB")
    best = _q92(canvas)
    monkeypatch.setattr(imaging_variant, "MAX_VARIANT_BYTES", len(best))
    assert _encode_within_budget(canvas) == best
    monkeypatch.setattr(imaging_variant, "MAX_VARIANT_BYTES", len(best) - 1)
    lower = _encode_within_budget(canvas)
    assert len(lower) <= len(best) - 1
    assert lower != best


def _q4(canvas: Image.Image) -> int:
    out = BytesIO()
    canvas.save(out, "JPEG", quality=4, optimize=True)
    return out.tell()


def test_encode_within_budget_smooths_at_the_floor(monkeypatch: pytest.MonkeyPatch) -> None:
    canvas = _noise((1200, 1600))
    raw = _q4(canvas)
    smooth = _q4(
        canvas.resize((600, 800), Image.Resampling.LANCZOS).resize(
            (1200, 1600), Image.Resampling.LANCZOS
        )
    )
    assert smooth < raw
    monkeypatch.setattr(imaging_variant, "MAX_VARIANT_BYTES", (smooth + raw) // 2)
    data = _encode_within_budget(canvas)
    assert len(data) <= (smooth + raw) // 2
    with Image.open(BytesIO(data)) as out:
        assert out.size == (1200, 1600)


def test_encode_within_budget_refuses_when_nothing_fits(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(imaging_variant, "MAX_VARIANT_BYTES", 1000)
    with pytest.raises(VariantTooLargeError) as err:
        _encode_within_budget(_noise((1200, 1600)))
    assert err.value.code == "variant_too_large"


@pytest.mark.parametrize("mounting", [0, 90])
@pytest.mark.parametrize("source", ["noise", "gradient"])
def test_prepare_variant_never_exceeds_budget(source: str, mounting: int) -> None:
    """The budget holds for the worst sources in both orientations."""
    image = (
        _noise((1600, 1600))
        if source == "noise"
        else Image.linear_gradient("L").resize((1600, 1600)).convert("RGB")
    )
    out = BytesIO()
    image.save(out, "PNG")
    target = (1200, 1600) if mounting == 0 else (1600, 1200)
    data = prepare_variant(out.getvalue(), target, 0, (0.5, 0.5), "cover", "white", 0, {})
    assert len(data) <= MAX_VARIANT_BYTES


# --------------------------------------------------------- library


async def test_add_disk_reserve_both_sides(lib: Library, monkeypatch: pytest.MonkeyPatch) -> None:
    data = _png()
    _free(monkeypatch, DISK_RESERVE_BYTES + len(data) - 1)
    with pytest.raises(DiskFullError):
        await lib.add(data, title=None, source="test")
    assert (await lib.list(None))[0] == []
    _free(monkeypatch, DISK_RESERVE_BYTES + len(data))
    assert (await lib.add(data, title=None, source="test")).width == 400


async def test_add_duplicate_never_refused_for_disk(
    lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    image = await lib.add(_png(), title=None, source="test")
    _free(monkeypatch, 0)
    assert (await lib.add(_png(), title=None, source="test")).id == image.id


def _issue(hass: HomeAssistant, issue_id: str) -> ir.IssueEntry | None:
    return ir.async_get(hass).async_get_issue(DOMAIN, issue_id)


async def test_storage_low_issue_thresholds(
    hass: HomeAssistant, lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    _free(monkeypatch, STORAGE_WARN_FREE_BYTES)
    await lib.check_storage()
    assert _issue(hass, "storage_low") is None
    _free(monkeypatch, STORAGE_WARN_FREE_BYTES - 1)
    await lib.check_storage()
    assert _issue(hass, "storage_low") is not None
    _free(monkeypatch, STORAGE_WARN_FREE_BYTES)
    await lib.check_storage()
    assert _issue(hass, "storage_low") is None


async def test_storage_low_raised_by_a_new_image(
    hass: HomeAssistant, lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    _free(monkeypatch, STORAGE_WARN_FREE_BYTES - 1)
    await lib.add(_png(), title=None, source="test")
    assert _issue(hass, "storage_low") is not None


async def test_backup_issue_thresholds(
    hass: HomeAssistant, lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    _free(monkeypatch, STORAGE_WARN_FREE_BYTES)

    async def usage(total: int) -> dict[str, int]:
        return {"original": total - 3, "variant": 1, "thumb": 1, "trash": 1}

    with patch.object(lib, "usage", lambda: usage(BACKUP_WARN_BYTES)):
        await lib.check_storage()
    assert _issue(hass, "library_large_for_backup") is None
    with patch.object(lib, "usage", lambda: usage(BACKUP_WARN_BYTES + 1)):
        await lib.check_storage()
    issue = _issue(hass, "library_large_for_backup")
    assert issue is not None
    assert {
        k: v for k, v in issue.translation_placeholders.items() if not k.startswith("help_")
    } == {"size": "10"}


async def test_mpo_original_is_stored_as_jpg(lib: Library) -> None:
    out = BytesIO()
    first = Image.new("RGB", (40, 30), "red")
    first.save(out, "MPO", save_all=True, append_images=[Image.new("RGB", (40, 30), "blue")])
    assert Image.open(BytesIO(out.getvalue())).format == "MPO"
    image = await lib.add(out.getvalue(), title=None, source="test")
    assert (await lib.original_path(image.id)).name == "original.jpg"
