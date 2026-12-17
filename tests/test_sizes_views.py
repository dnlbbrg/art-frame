"""File size limits: upload views, media import and websocket answers."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
from typing import Any
from unittest.mock import patch

from aiohttp import FormData
from homeassistant.components.media_source import PlayMedia
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from PIL import Image
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio import http as http_mod, imaging
from custom_components.artframe_studio.const import (
    DECODE_BUDGET_PIXELS,
)
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.media_source import async_import_media
from custom_components.artframe_studio.models import AlbumEntry
from tests.panel_support import FakeApp, FakeRuntime, setup_panel
from tests.sizes_support import BASE, RESOLVE, _free, _jpeg, _png, lib

__all__ = ["lib"]

# ---------------------------------------------------- views


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    return await setup_panel(hass, tmp_path)


def _form(data: bytes, filename: str = "a.png", content_type: str = "image/png") -> FormData:
    body = FormData()
    body.add_field("file", data, filename=filename, content_type=content_type)
    return body


async def test_upload_too_large_names_the_limit(rt: FakeRuntime, hass_client) -> None:
    client = await hass_client()
    with patch.object(http_mod, "MAX_UPLOAD_BYTES", 500):
        reply = await client.post(f"{BASE}/upload", data=_form(_png()))
    assert reply.status == 413
    assert (await reply.json())["limit_mb"] == 40


async def test_upload_answers_intake_codes(
    rt: FakeRuntime, hass_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = await hass_client()
    tiff = BytesIO()
    Image.new("RGB", (20, 20)).save(tiff, "TIFF")
    reply = await client.post(f"{BASE}/upload", data=_form(tiff.getvalue(), "a.tif"))
    assert reply.status == 415
    assert (await reply.json())["errors"][0] == {
        "filename": "a.tif",
        "error": "unsupported_format",
        "format": "TIFF",
    }
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    reply = await client.post(f"{BASE}/upload", data=_form(_png()))
    assert reply.status == 415
    assert (await reply.json())["errors"][0]["error"] == "too_many_pixels"
    assert (await reply.json())["errors"][0]["megapixels"] == 1


async def test_upload_jpeg_over_pixel_limit_is_scaled_and_stored(
    rt: FakeRuntime, hass_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = await hass_client()
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    reply = await client.post(f"{BASE}/upload", data=_form(_jpeg(), "a.jpg", "image/jpeg"))
    assert reply.status == 200
    entry = (await reply.json())["images"][0]
    assert entry["scaled"] == [200, 150]
    assert (await rt.library.get(entry["id"])).width == 200


async def test_upload_disk_full_answers_507(
    rt: FakeRuntime, hass_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = await hass_client()
    _free(monkeypatch, 0)
    reply = await client.post(f"{BASE}/upload", data=_form(_png()))
    assert reply.status == 507
    assert (await reply.json())["code"] == "disk_full"


async def test_background_upload_uses_intake_codes(
    rt: FakeRuntime, hass_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = await hass_client()
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    reply = await client.post(f"{BASE}/background", data=_form(_png()))
    assert reply.status == 415
    assert await reply.json() == {
        "error": "too_many_pixels",
        "code": "too_many_pixels",
        "message": "too_many_pixels",
        "megapixels": 1,
    }


async def test_album_thumb_proxy_caps_the_body(
    rt: FakeRuntime, hass_client, aioclient_mock: AiohttpClientMocker
) -> None:
    client = await hass_client()
    url = "https://frames.s3.amazonaws.com/t.png?X-Amz-Signature=s"
    rt.app = FakeApp([AlbumEntry(1, 7, 0, True, url, "https://m", None, None, True)])
    body = _png()
    aioclient_mock.get(url, content=body)
    with patch.object(http_mod, "MAX_UPLOAD_BYTES", len(body)):
        assert (await client.get(f"{BASE}/frame/F1/album/7/thumb")).status == 200
    with patch.object(http_mod, "MAX_UPLOAD_BYTES", len(body) - 1):
        assert (await client.get(f"{BASE}/frame/F1/album/7/thumb")).status == 502


async def test_original_is_streamed_with_its_type(rt: FakeRuntime, hass_client) -> None:
    client = await hass_client()
    image = await rt.library.add(_jpeg(), title=None, source="test")
    path = await rt.library.original_path(image.id)
    # Libraries from before the MPO mapping hold original.mpo; it is a JPEG all the same.
    path.rename(path.with_suffix(".mpo"))
    reply = await client.get(f"{BASE}/image/{image.id}/original")
    assert reply.status == 200
    assert reply.content_type == "image/jpeg"
    assert await reply.read() == _jpeg()


# ------------------------------------------------- media import, websocket


async def _import(hass: HomeAssistant, lib: Library, path: Path) -> Any:
    with patch(RESOLVE, return_value=PlayMedia("x", "image/png", path=path)):
        return await async_import_media(hass, lib, "media-source://x/a")


async def test_media_import_size_both_sides(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    path = tmp_path / "a.png"
    path.write_bytes(_png())
    size = path.stat().st_size
    with patch("custom_components.artframe_studio.importing.MAX_UPLOAD_BYTES", size):
        result = await _import(hass, lib, path)
    assert (result.image.width, result.scaled) == (400, None)
    with (
        patch("custom_components.artframe_studio.importing.MAX_UPLOAD_BYTES", size - 1),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _import(hass, lib, path)
    assert err.value.translation_key == "image_too_large"
    assert err.value.translation_placeholders == {"size": "1"}


async def test_media_import_disk_full_is_not_invalid_image(
    hass: HomeAssistant, lib: Library, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "a.png"
    path.write_bytes(_png())
    _free(monkeypatch, 0)
    with pytest.raises(ServiceValidationError) as err:
        await _import(hass, lib, path)
    assert err.value.translation_key == "disk_full"


async def test_media_import_too_many_pixels_names_them(
    hass: HomeAssistant, lib: Library, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "a.png"
    path.write_bytes(_png())
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    with pytest.raises(ServiceValidationError) as err:
        await _import(hass, lib, path)
    assert err.value.translation_key == "image_too_many_pixels"
    assert err.value.translation_placeholders == {"mp": "1"}


async def test_ws_import_reports_scaled(
    hass: HomeAssistant,
    rt: FakeRuntime,
    hass_ws_client,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(_jpeg())
    monkeypatch.setattr(imaging, "MAX_UPLOAD_PIXELS", 400 * 300 - 1)
    client = await hass_ws_client(hass)
    with patch(RESOLVE, return_value=PlayMedia("x", "image/jpeg", path=path)):
        await client.send_json_auto_id(
            {"type": "artframe_studio/import_media", "media_content_id": "media-source://x/a"}
        )
        reply = await client.receive_json()
    assert reply["success"]
    assert reply["result"]["scaled"] == [200, 150]


async def test_ws_storage_free_is_not_in_the_total(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, monkeypatch: pytest.MonkeyPatch
) -> None:
    await rt.library.add(_png(), title=None, source="test")
    _free(monkeypatch, 123_456_789_000)
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/bootstrap"})
    storage = (await client.receive_json())["result"]["system"]["storage"]
    assert storage["free"] == 123_456_789_000
    parts = ("originals", "variants", "thumbs", "trash")
    assert storage["total"] == sum(storage[k] for k in parts)
    # the Settings readout names the pictures and files of each part
    assert set(storage["counts"]) == set(parts)
    assert storage["counts"]["originals"] == 1
    assert storage["counts"]["trash"] == 0


def test_decode_budget_is_48_megapixels() -> None:
    """48 MP in flight."""
    assert DECODE_BUDGET_PIXELS == 48_000_000
