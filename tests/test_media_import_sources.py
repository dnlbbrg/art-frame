"""Importing from camera and image entities, local files, bad URLs and vanished albums."""

from __future__ import annotations

from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.components.media_source import MediaImage, PlayMedia, Unresolvable
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.setup import async_setup_component
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import MAX_UPLOAD_BYTES
from custom_components.artframe_studio.importing import async_fetch_image
from custom_components.artframe_studio.media_source import async_import_media
from tests.panel_support import FakeRuntime, png, setup_panel
from tests.test_websocket import call

STILL = "custom_components.artframe_studio.importing.media_source.async_get_media_image"
RESOLVE = "custom_components.artframe_studio.importing.media_source.async_resolve_media"
IMAGE = png()


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


async def _key(coro: Any) -> str:
    with pytest.raises(ServiceValidationError) as err:
        await coro
    return str(err.value.translation_key)


# ------------------------------------------------------- stills from cameras and image entities


async def test_action_takes_a_still_instead_of_downloading_the_stream(hass: HomeAssistant) -> None:
    with (
        patch(STILL, new=AsyncMock(return_value=MediaImage(IMAGE, "image/jpeg"))),
        patch(RESOLVE, new=AsyncMock(side_effect=AssertionError("stream resolved"))),
    ):
        data = await async_fetch_image(hass, media_content_id="media-source://image/image.a")
    assert data == IMAGE


async def test_panel_takes_a_still_instead_of_downloading_the_stream(
    hass: HomeAssistant, rt: FakeRuntime, aioclient_mock: AiohttpClientMocker
) -> None:
    with (
        patch(STILL, new=AsyncMock(return_value=MediaImage(IMAGE, "image/png"))),
        patch(RESOLVE, new=AsyncMock(side_effect=AssertionError("stream resolved"))),
    ):
        image = (
            await async_import_media(hass, rt.library, "media-source://camera/camera.door")
        ).image
    assert image.source == "media_source"
    assert aioclient_mock.call_count == 0


@pytest.mark.parametrize("error", [Unresolvable("off"), HomeAssistantError("snapshot timed out")])
async def test_a_still_that_cannot_be_taken_is_unresolvable(
    hass: HomeAssistant, rt: FakeRuntime, error: Exception
) -> None:
    with patch(STILL, new=AsyncMock(side_effect=error)):
        assert await _key(async_fetch_image(hass, media_content_id="media-source://x/y")) == (
            "media_unresolvable"
        )
        assert await _key(async_import_media(hass, rt.library, "media-source://x/y")) == (
            "media_unresolvable"
        )


async def test_a_still_must_be_an_image_within_the_size_limit(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    for still, key in (
        (MediaImage(b"x", "text/html"), "not_an_image"),
        (MediaImage(b"\0" * (MAX_UPLOAD_BYTES + 1), "image/png"), "image_too_large"),
    ):
        with patch(STILL, new=AsyncMock(return_value=still)):
            assert await _key(async_fetch_image(hass, media_content_id="media-source://x/y")) == key
            assert await _key(async_import_media(hass, rt.library, "media-source://x/y")) == key


# ----------------------------------------------------------------------- local media files


@pytest.fixture
async def media_dir(hass: HomeAssistant, tmp_path: Path) -> Path:
    """Serve a real local media folder through Home Assistant's own local source."""
    folder = tmp_path / "media"
    folder.mkdir()
    hass.config.media_dirs = {"local": str(folder)}
    assert await async_setup_component(hass, "media_source", {})
    return folder


@pytest.mark.parametrize(
    ("name", "key"),
    [("gone.jpg", "file_unreadable"), ("no-extension", "media_unresolvable")],
)
async def test_missing_or_untyped_local_file_is_a_readable_refusal(
    hass: HomeAssistant, rt: FakeRuntime, media_dir: Path, name: str, key: str
) -> None:
    target = f"media-source://media_source/local/{name}"
    assert await _key(async_fetch_image(hass, media_content_id=target)) == key
    assert await _key(async_import_media(hass, rt.library, target)) == key


async def test_existing_local_file_still_imports(
    hass: HomeAssistant, rt: FakeRuntime, media_dir: Path
) -> None:
    (media_dir / "a.png").write_bytes(IMAGE)
    target = "media-source://media_source/local/a.png"
    assert await async_fetch_image(hass, media_content_id=target) == IMAGE
    image = (await async_import_media(hass, rt.library, target)).image
    assert image.original_name == "local/a.png"


# ------------------------------------------------------------------------ malformed URLs


@pytest.mark.parametrize(
    "url",
    ["http://foo..bar/x.jpg", "http://[abc/x.jpg", f"http://{'a' * 64}.example/x.jpg"],
)
async def test_malformed_url_is_invalid_url(hass: HomeAssistant, url: str) -> None:
    async def getaddrinfo(host: str, *_: Any, **__: Any) -> list[Any]:
        host.encode("idna")  # what the real lookup does first: an empty or long label raises
        return []

    with patch.object(hass.loop, "getaddrinfo", getaddrinfo):
        assert await _key(async_fetch_image(hass, url=url)) == "invalid_url"


async def test_redirect_to_a_malformed_location_is_a_failed_download(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get("https://example.com/a", status=302, headers={"Location": "http://[abc"})
    with patch(
        "custom_components.artframe_studio.importing._resolve",
        new=AsyncMock(return_value=["93.184.216.34"]),
    ):
        assert await _key(async_fetch_image(hass, url="https://example.com/a")) == (
            "download_failed"
        )


# --------------------------------------------------------------------- redirects, albums


async def test_panel_import_refuses_a_redirect_without_following_it(
    hass: HomeAssistant, rt: FakeRuntime, aioclient_mock: AiohttpClientMocker
) -> None:
    aioclient_mock.get(
        "http://nas.local/a.png",
        status=302,
        headers={"Location": "http://nas.local/b.png"},
        content=b"<html>moved</html>",
    )
    aioclient_mock.get("http://nas.local/b.png", content=IMAGE)
    with (
        patch(
            RESOLVE, new=AsyncMock(return_value=PlayMedia("http://nas.local/a.png", "image/png"))
        ),
        patch(STILL, new=AsyncMock(return_value=None)),
        patch(
            "custom_components.artframe_studio.media_source.async_process_play_media_url",
            side_effect=lambda hass, url: url,
        ),
    ):
        assert await _key(async_import_media(hass, rt.library, "media-source://x/a")) == (
            "download_failed"
        )
    assert [str(call[1]) for call in aioclient_mock.mock_calls] == ["http://nas.local/a.png"]


async def test_unknown_album_is_refused_before_anything_is_fetched(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(hass)
    with (
        patch(STILL, new=AsyncMock(return_value=None)) as still,
        patch(RESOLVE, new=AsyncMock()) as resolve,
    ):
        reply = await call(
            client,
            {
                "type": "artframe_studio/import_media",
                "media_content_id": "media-source://x/y",
                "album_id": "gone",
            },
        )
        assert await _key(
            async_import_media(hass, rt.library, "media-source://x/y", albums=["gone"])
        ) == ("unknown_album")
    assert not reply["success"]
    assert reply["error"]["translation_key"] == "unknown_album"
    still.assert_not_called()
    resolve.assert_not_called()


async def test_album_deleted_during_the_download_is_unknown_album(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    album = await rt.library.create_album("Trip")

    async def fetch_and_lose_album(*_: Any) -> bytes:
        await rt.library.delete_album(album.id)
        return IMAGE

    with (
        patch(STILL, new=AsyncMock(return_value=None)),
        patch(RESOLVE, new=AsyncMock(return_value=PlayMedia("/a.png", "image/png"))),
        patch(
            "custom_components.artframe_studio.media_source._fetch",
            new=fetch_and_lose_album,
        ),
    ):
        key = await _key(
            async_import_media(hass, rt.library, "media-source://x/y", albums=[album.id])
        )
    assert key == "unknown_album"
