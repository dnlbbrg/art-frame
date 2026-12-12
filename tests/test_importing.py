"""Tests for fetching images from media sources and URLs."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, patch

from homeassistant.components.media_source import PlayMedia, Unresolvable
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import MAX_UPLOAD_BYTES
from custom_components.artframe_studio.importing import async_fetch_image


def _public(host: str = "93.184.216.34") -> object:
    return patch(
        "custom_components.artframe_studio.importing._resolve",
        new=AsyncMock(return_value=[host]),
    )


async def test_fetch_url_returns_bytes(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/a.jpg", content=b"abc")
    with _public():
        assert await async_fetch_image(hass, url="https://example.com/a.jpg") == b"abc"


@pytest.mark.parametrize(
    "url", ["ftp://example.com/a", "file:///etc/passwd", "https:///x", "nonsense"]
)
async def test_url_scheme_and_shape_validated(hass: HomeAssistant, url: str) -> None:
    with pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url=url)
    assert err.value.translation_key == "invalid_url"


@pytest.mark.parametrize("host", ["127.0.0.1", "10.0.0.5", "192.168.1.2", "169.254.169.254", "::1"])
async def test_private_addresses_are_refused(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, host: str
) -> None:
    aioclient_mock.get("https://evil.example/a", content=b"secret")
    with _public(host), pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url="https://evil.example/a")
    assert err.value.translation_key == "invalid_url"
    assert aioclient_mock.call_count == 0


async def test_redirect_to_private_address_is_refused(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get(
        "https://example.com/a", status=302, headers={"Location": "http://192.168.1.1/x"}
    )
    with _public(), pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url="https://example.com/a")
    assert err.value.translation_key == "invalid_url"


async def test_public_redirect_is_followed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get(
        "https://example.com/a", status=302, headers={"Location": "https://cdn.example.com/b"}
    )
    aioclient_mock.get("https://cdn.example.com/b", content=b"img")
    with _public():
        assert await async_fetch_image(hass, url="https://example.com/a") == b"img"


async def test_oversize_download_is_refused(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/big", content=b"x" * (MAX_UPLOAD_BYTES + 1))
    with _public(), pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url="https://example.com/big")
    assert err.value.translation_key == "image_too_large_unknown"


async def test_http_error_is_reported(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/a", status=404)
    with _public(), pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url="https://example.com/a")
    assert err.value.translation_key == "download_failed"


async def test_media_source_with_local_path(hass: HomeAssistant, tmp_path: Path) -> None:
    path = tmp_path / "a.jpg"
    path.write_bytes(b"from-disk")
    media = PlayMedia("/media/local/a.jpg", "image/jpeg", path=path)
    with patch(
        "custom_components.artframe_studio.importing.media_source.async_resolve_media",
        new=AsyncMock(return_value=media),
    ):
        assert (
            await async_fetch_image(
                hass, media_content_id="media-source://media_source/local/a.jpg"
            )
            == b"from-disk"
        )


async def test_media_source_with_url(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    media = PlayMedia("http://nas.local/a.jpg", "image/jpeg")
    aioclient_mock.get("http://nas.local/a.jpg", content=b"from-url")
    with (
        patch(
            "custom_components.artframe_studio.importing.media_source.async_resolve_media",
            new=AsyncMock(return_value=media),
        ),
        patch(
            "custom_components.artframe_studio.importing.async_process_play_media_url",
            side_effect=lambda hass, url: url,
        ),
    ):
        assert await async_fetch_image(hass, media_content_id="media-source://x/a") == b"from-url"


async def test_media_source_non_image_is_refused(hass: HomeAssistant) -> None:
    media = PlayMedia("/x.mp3", "audio/mpeg")
    with (
        patch(
            "custom_components.artframe_studio.importing.media_source.async_resolve_media",
            new=AsyncMock(return_value=media),
        ),
        pytest.raises(ServiceValidationError) as err,
    ):
        await async_fetch_image(hass, media_content_id="media-source://x/a.mp3")
    assert err.value.translation_key == "not_an_image"


async def test_media_source_unresolvable(hass: HomeAssistant) -> None:
    with (
        patch(
            "custom_components.artframe_studio.importing.media_source.async_resolve_media",
            new=AsyncMock(side_effect=Unresolvable("nope")),
        ),
        pytest.raises(ServiceValidationError) as err,
    ):
        await async_fetch_image(hass, media_content_id="media-source://x/a")
    assert err.value.translation_key == "media_unresolvable"


async def test_exactly_one_source_required(hass: HomeAssistant) -> None:
    with pytest.raises(ServiceValidationError):
        await async_fetch_image(hass, url=None, media_content_id=None)


async def test_content_length_exactly_limit_streams(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/a", content=b"abcd", headers={"Content-Length": "4"})
    with _public(), patch("custom_components.artframe_studio.importing.MAX_UPLOAD_BYTES", 4):
        assert await async_fetch_image(hass, url="https://example.com/a") == b"abcd"


async def test_content_length_limit_plus_one_names_the_size(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    announced = str(MAX_UPLOAD_BYTES + 1)
    aioclient_mock.get("https://example.com/a", content=b"x", headers={"Content-Length": announced})
    with _public(), pytest.raises(ServiceValidationError) as err:
        await async_fetch_image(hass, url="https://example.com/a")
    assert err.value.translation_key == "image_too_large"
    # A whole number, rounded up, so every language reads it the same (no "40,0" vs "40.0").
    assert err.value.translation_placeholders == {"size": "41"}


async def test_malformed_content_length_falls_back_to_the_stream(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/a", content=b"img", headers={"Content-Length": "abc"})
    with _public():
        assert await async_fetch_image(hass, url="https://example.com/a") == b"img"
