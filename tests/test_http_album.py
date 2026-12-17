"""Tests for the frame's own album listing shared between thumbnails and the panel."""

from __future__ import annotations

import asyncio
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.api.errors import ApiUnavailableError
from custom_components.artframe_studio.http_album import async_album_entries
from custom_components.artframe_studio.models import AlbumEntry
from tests.panel_support import (
    FakeApp,
    FakeRuntime,
    panel_rt,  # noqa: F401
    png,
)

BASE = "/api/artframe_studio"
URL = "https://frames.s3.amazonaws.com/t.png?X-Amz-Signature=s"
ENTRY = AlbumEntry(1, 7, 0, True, URL, "https://m", None, None, True)


class SlowApp(FakeApp):
    """Answers only after ``release`` is set, or fails then."""

    def __init__(self, fail: bool = False) -> None:
        super().__init__([ENTRY])
        self.release = asyncio.Event()
        self.fail = fail

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        self.calls += 1
        await self.release.wait()
        if self.fail:
            raise ApiUnavailableError("app down")
        return self.entries


async def _thumbs(client: Any, count: int) -> list[Any]:
    tasks = [
        asyncio.ensure_future(client.get(f"{BASE}/frame/F1/album/7/thumb")) for _ in range(count)
    ]
    for _ in range(20):  # let every request reach the listing
        await asyncio.sleep(0)
    return tasks


async def test_thumbnails_of_one_album_share_one_listing(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, aioclient_mock
) -> None:
    aioclient_mock.get(URL, content=png())
    rt.app = app = SlowApp()  # type: ignore[assignment]
    tasks = await _thumbs(await hass_client(), 10)
    app.release.set()
    assert [(await t).status for t in tasks] == [200] * 10
    assert app.calls == 1


async def test_failing_listing_answers_every_thumbnail_with_a_bad_gateway(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    rt.app = app = SlowApp(fail=True)  # type: ignore[assignment]
    tasks = await _thumbs(await hass_client(), 10)
    app.release.set()
    assert [(await t).status for t in tasks] == [502] * 10
    assert app.calls == 1


async def test_a_cancelled_request_does_not_break_the_shared_listing(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, aioclient_mock
) -> None:
    aioclient_mock.get(URL, content=png())
    rt.app = app = SlowApp()  # type: ignore[assignment]
    tasks = await _thumbs(await hass_client(), 3)
    tasks[0].cancel()
    await asyncio.sleep(0)
    app.release.set()
    assert [(await t).status for t in tasks[1:]] == [200, 200]
    assert app.calls == 1


async def test_fresh_reads_the_listing_anew(hass: HomeAssistant, rt: FakeRuntime) -> None:
    rt.app = app = FakeApp([ENTRY])  # type: ignore[assignment]
    await async_album_entries(hass, rt, "F1")
    await async_album_entries(hass, rt, "F1")
    assert app.calls == 1
    await async_album_entries(hass, rt, "F1", fresh=True)
    assert app.calls == 2


async def test_failed_listing_is_read_again_by_the_next_request(
    hass: HomeAssistant, rt: FakeRuntime
) -> None:
    rt.app = app = SlowApp(fail=True)  # type: ignore[assignment]
    app.release.set()
    with pytest.raises(ApiUnavailableError):
        await async_album_entries(hass, rt, "F1")
    with pytest.raises(ApiUnavailableError):
        await async_album_entries(hass, rt, "F1")
    assert app.calls == 2


async def test_frame_album_command_reports_a_failing_app_api(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    rt.app = app = SlowApp(fail=True)  # type: ignore[assignment]
    app.release.set()
    client = await hass_ws_client(hass)
    await client.send_json_auto_id(
        {"type": "artframe_studio/frame/album", "device_id": "F1", "fresh": True}
    )
    reply = await client.receive_json()
    assert not reply["success"]
    assert reply["error"]["translation_key"] == "api_error"
