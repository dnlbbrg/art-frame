"""Tests for the frame coordinator."""

from __future__ import annotations

from datetime import timedelta
from email.utils import format_datetime
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.app import AppClient
from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiCommandError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.api.openapi import BASE_URL, OpenApiClient
from custom_components.artframe_studio.battery_store import BatteryReadings
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.coordinator import FrameCoordinator, fetch_bytes

from .fakes import DEVICE, HOST, FakeFrame, FakeLimiter, FakeOpenApi, frame_info, pattern
from .module_fakes import make_entry


def _coordinator(
    hass: HomeAssistant, frame: FakeFrame, limiter: FakeLimiter | None = None
) -> FrameCoordinator:
    return FrameCoordinator(
        hass,
        None,
        frame_info(),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        limiter or FakeLimiter(),  # type: ignore[arg-type]
    )


async def test_downloads_image_once_per_object_key(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    data = pattern(1)
    frame.show(data)
    coordinator = _coordinator(hass, frame)
    await coordinator.async_refresh()
    await coordinator.async_refresh()
    assert coordinator.cached == data
    assert coordinator.cached_key == frame.displayed
    assert aioclient_mock.call_count == 1
    other = pattern(2)
    frame.show(other)
    await coordinator.async_refresh()
    assert coordinator.cached == other
    assert aioclient_mock.call_count == 2


async def test_shown_since_is_known_only_after_a_seen_change(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator = _coordinator(hass, frame)
    await coordinator.async_refresh()
    # The image was already there when we started: when it began is unknown.
    assert coordinator.data.reported.shown_since is None
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
    frame.show(pattern(2))
    await coordinator.async_refresh()
    since = coordinator.data.reported.shown_since
    assert since == coordinator.data.reported.observed_at
    # A later poll of the same image keeps the moment of the change, not the poll time.
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since == since


async def test_gen1_key_change_without_same_image_is_not_shown(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """While a delivery waits, a changed key counts only once the frame shows our picture."""
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator = _coordinator(hass, frame)
    await coordinator.async_refresh()
    sent = pattern(2)
    coordinator.expect(sent)
    # Gen 1: the key briefly points at another album picture.
    frame.show(pattern(3))
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since is None
    # Our picture arrives as a new cloud object: now the change is real.
    frame.show(sent)
    await coordinator.async_refresh()
    since = coordinator.data.reported.shown_since
    assert since == coordinator.data.reported.observed_at
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since == since


async def test_other_picture_keeps_its_first_poll_once_nobody_waits(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """A picture that replaced ours stays unknown while we wait, then starts at its first poll."""
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator = _coordinator(hass, frame)
    await coordinator.async_refresh()
    coordinator.expect(pattern(2))
    frame.show(pattern(3))
    await coordinator.async_refresh()
    first = coordinator.data.reported.observed_at
    assert coordinator.data.reported.shown_since is None
    coordinator.expect(None)
    await coordinator.async_refresh()
    assert coordinator.data.reported.shown_since == first


async def test_failed_download_keeps_status_and_retries(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator = _coordinator(hass, frame)
    aioclient_mock.clear_requests()
    aioclient_mock.get(f"{HOST}/{frame.displayed}", status=500)
    await coordinator.async_refresh()
    assert coordinator.last_update_success
    assert coordinator.data.reported is not None
    assert coordinator.cached is None


async def test_interval_follows_limiter(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    limiter = FakeLimiter()
    coordinator = _coordinator(hass, FakeFrame(aioclient_mock), limiter)
    assert coordinator.update_interval == timedelta(minutes=15)
    limiter.interval = timedelta(minutes=30)
    await coordinator.async_refresh()
    assert coordinator.update_interval == timedelta(minutes=30)


async def test_budget_error_marks_update_failed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    coordinator = _coordinator(hass, frame)

    async def boom(device_id: str, kind: str = "status") -> None:
        raise ApiBudgetError("used up")

    coordinator._openapi.status = boom  # type: ignore[method-assign]
    assert await coordinator.poll() is None
    assert not coordinator.last_update_success


async def test_vendor_error_code_logs_one_line_and_no_traceback(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    caplog: pytest.LogCaptureFixture,
) -> None:
    coordinator = _coordinator(hass, FakeFrame(aioclient_mock))

    async def refused(device_id: str, kind: str = "status") -> None:
        raise ApiCommandError(190, "upstream error")

    coordinator._openapi.status = refused  # type: ignore[method-assign]
    await coordinator.async_refresh()
    await coordinator.async_refresh()
    assert not coordinator.last_update_success
    assert "190: upstream error" in str(coordinator.last_exception)
    errors = [r for r in caplog.records if r.levelname == "ERROR"]
    assert len(errors) == 1
    assert errors[0].exc_info is None
    assert "Unexpected error" not in caplog.text


async def test_auth_error_is_not_swallowed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    coordinator = _coordinator(hass, FakeFrame(aioclient_mock))

    async def boom(device_id: str, kind: str = "status") -> None:
        raise ApiAuthError("bad token")

    coordinator._openapi.status = boom  # type: ignore[method-assign]
    await coordinator.async_refresh()
    assert not coordinator.last_update_success
    assert "bad token" in str(coordinator.last_exception)


async def test_wrong_clock_while_polling_raises_repair_instead_of_reauth(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    entry = make_entry()
    entry.add_to_hass(hass)
    frame = frame_info()
    limiter = RequestLimiter(hass, 1000)
    openapi = OpenApiClient(async_get_clientsession(hass), "token", "secret", limiter)
    coordinator = FrameCoordinator(hass, entry, frame, openapi, limiter)
    server_time = dt_util.utcnow() + dt_util.dt.timedelta(minutes=7)
    aioclient_mock.get(
        f"{BASE_URL}/devices/{frame.device_id}/status",
        status=401,
        headers={"Date": format_datetime(server_time, usegmt=True)},
    )
    await coordinator.async_refresh()
    await hass.async_block_till_done()
    assert not coordinator.last_update_success
    assert hass.config_entries.flow.async_progress_by_handler(DOMAIN) == []
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "clock_skew")
    assert issue is not None
    assert {
        k: v for k, v in issue.translation_placeholders.items() if not k.startswith("help_")
    } == {"skew_minutes": "7"}
    # The next good poll removes the repair again.
    coordinator._openapi = FakeOpenApi(FakeFrame(aioclient_mock))  # type: ignore[assignment]
    coordinator._limiter = FakeLimiter()  # type: ignore[assignment]
    await coordinator.async_refresh()
    assert coordinator.last_update_success
    assert ir.async_get(hass).async_get_issue(DOMAIN, "clock_skew") is None


class _Stream:
    def __init__(self, chunks: list[bytes], length: int | None) -> None:
        self._chunks = chunks
        self.headers = {} if length is None else {"Content-Length": str(length)}
        self.status = 200
        self.content = self

    async def __aenter__(self) -> _Stream:
        return self

    async def __aexit__(self, *exc: object) -> None:
        return None

    def get(self, url: str, **kwargs: object) -> _Stream:
        return self

    async def iter_chunked(self, size: int):  # type: ignore[no-untyped-def]
        for chunk in self._chunks:
            yield chunk


async def test_fetch_bytes_reads_all_chunks_until_eof(hass: HomeAssistant) -> None:
    stream = _Stream([b"ab", b"cd", b"ef"], 6)
    with patch(
        "custom_components.artframe_studio.coordinator.async_get_clientsession",
        return_value=stream,
    ):
        assert await fetch_bytes(hass, "https://x.s3.amazonaws.com/y") == b"abcdef"


async def test_fetch_bytes_rejects_truncated_body(hass: HomeAssistant) -> None:
    stream = _Stream([b"ab", b"cd"], 6)
    with (
        patch(
            "custom_components.artframe_studio.coordinator.async_get_clientsession",
            return_value=stream,
        ),
        pytest.raises(ApiUnavailableError),
    ):
        await fetch_bytes(hass, "https://x.s3.amazonaws.com/y")


@pytest.mark.parametrize(
    "url",
    [
        "http://x.s3.amazonaws.com/y",
        "https://evil.example/y",
        "https://amazonaws.com.evil.example/y",
        "https://evilamazonaws.com/y",
        "file:///etc/passwd",
        "",
    ],
)
async def test_fetch_bytes_refuses_links_off_the_vendor_hosts(
    hass: HomeAssistant, url: str
) -> None:
    stream = _Stream([b"ab"], 2)
    with (
        patch(
            "custom_components.artframe_studio.coordinator.async_get_clientsession",
            return_value=stream,
        ) as session,
        pytest.raises(ApiUnavailableError),
    ):
        await fetch_bytes(hass, url)
    session.assert_not_called()


# ------------------------------------------------------------ battery readings


async def test_poll_records_battery_reading(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    readings = BatteryReadings(hass)
    await readings.load([DEVICE])
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
        readings=readings,
    )
    await coordinator.async_refresh()
    await coordinator.async_refresh()
    rows = readings.readings(DEVICE)
    # FakeOpenApi reports 80 % every time: one row whose last poll moved on.
    assert [s.level for s in rows] == [80]
    assert rows[0].until == coordinator.data.observed_at
    assert readings.last_poll(DEVICE) == coordinator.data.observed_at


async def test_new_object_records_refresh(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    readings = BatteryReadings(hass)
    await readings.load([DEVICE])
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
        readings=readings,
    )
    await coordinator.async_refresh()
    # The picture found at the first poll is no change.
    assert readings.refreshes(DEVICE) == []
    await coordinator.async_refresh()
    assert readings.refreshes(DEVICE) == []
    frame.show(pattern(2))
    await coordinator.async_refresh()
    await coordinator.async_refresh()
    assert len(readings.refreshes(DEVICE)) == 1


@pytest.mark.parametrize(
    "reply",
    [
        {"statusCode": 100, "body": {"images": [{"id": 1}]}},
        {"statusCode": 100, "body": [1, 2]},
    ],
)
async def test_an_album_reply_of_another_shape_keeps_the_status_update_good(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, reply: dict[str, Any]
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    base = "https://wonderlabs.eu.api.switchbot.net"
    aioclient_mock.post(
        f"{base}/wonder/device/v3/getdevice",
        json={"statusCode": 100, "body": {"Items": [{"device_mac": DEVICE, "groupID": "G1"}]}},
    )
    aioclient_mock.post(f"{base}/device/artframe/api/v1/images/list", json=reply)
    app = AppClient(
        async_get_clientsession(hass),
        "me@example.com",
        None,
        RequestLimiter(hass, 5000),
        lambda _tokens: None,
        {"access_token": "a", "refresh_token": "r", "expires_at": 4_000_000_000, "region": "eu"},
    )
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
        app=app,
    )
    await coordinator.async_refresh()
    assert coordinator.last_update_success
    assert coordinator.data is not None
    assert coordinator.album is None
