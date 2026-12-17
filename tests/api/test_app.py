"""Tests for the read-only app API client."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

from aiohttp import ClientError
import pytest
from pytest_homeassistant.test_util.aiohttp import (
    AiohttpClientMocker,
    AiohttpClientMockResponse,
)
from yarl import URL

from custom_components.artframe_studio.api.app import AppClient
from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiError,
    ApiTwoFactorError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.api.limiter import APP_BLOCK, RequestLimiter

from ..conftest import load_fixture
from .app_support import (
    DEVICES,
    IMAGES,
    LOGIN,
    TOKEN,
    USERINFO,
    FakeLimiter,
    _calls,
    _client,
    _mock_login,
    _queue,
    _tokens,
)


async def test_login_and_region(session, aioclient_mock: AiohttpClientMocker) -> None:
    saved: list[dict] = []
    limiter = FakeLimiter()
    client = _client(session, saved, limiter)
    _mock_login(aioclient_mock)
    aioclient_mock.post(DEVICES, json=load_fixture("app_getdevice.json"))
    await client.login()
    meta = await client.device_meta()
    assert client.region == "eu"
    assert saved[0]["access_token"] == "acc1"
    assert saved[0]["refresh_token"] == "ref1"
    # The region is saved with the tokens, so a restart can refresh without a password login.
    assert saved[-1]["region"] == "eu"
    assert set(limiter.acquired) == {"app"}
    assert meta["AA0000000003"]["device_type"] == "W1176000"
    assert meta["AA0000000003"]["screen_size"] == 1
    assert meta["AA0000000001"]["screen_size"] is None
    assert meta["AA0000000003"]["wifi_version"] == 22
    assert _calls(aioclient_mock, "getdevice")[0][3]["authorization"] == "acc1"


async def test_list_album_parses_status_and_titles(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = _client(session, [])
    _mock_login(aioclient_mock)
    aioclient_mock.post(DEVICES, json=load_fixture("app_getdevice.json"))
    aioclient_mock.post(IMAGES, json=load_fixture("app_images_list_AA0000000002.json"))
    await client.login()
    entries = await client.list_album("aa0000000002")
    sent = _calls(aioclient_mock, "images/list")[0][2]
    assert sent["deviceID"] == "AA0000000002"
    assert sent["groupID"] == "G01-0000000000000-0000"
    assert [e.album_id for e in entries][:2] == [158490, 158460]
    pending = [e for e in entries if not e.on_frame]
    assert len(pending) == 1
    assert pending[0].created_by_api is True
    assert pending[0].image_index == 135
    assert pending[0].title is None
    assert entries[-1].created_by_api is False
    assert entries[-1].on_frame is True
    assert entries[0].thumb_url.startswith("https://")


async def test_refresh_on_401_once(session, aioclient_mock: AiohttpClientMocker) -> None:
    saved: list[dict] = []
    limiter = FakeLimiter()
    client = _client(session, saved, limiter)
    _mock_login(aioclient_mock)
    await client.login()
    fixture = load_fixture("app_getdevice.json")
    _queue(aioclient_mock, DEVICES, (401, None), (200, fixture), (401, None), (401, None))
    _queue(
        aioclient_mock,
        TOKEN,
        (200, {"access_token": "acc2", "expires_in": 7200}),
        (200, {"access_token": "acc3", "expires_in": 7200}),
    )
    meta = await client.device_meta()
    assert len(_calls(aioclient_mock, "oauth/token")) == 1
    assert "AA0000000001" in meta
    assert saved[-1]["access_token"] == "acc2"
    assert saved[-1]["refresh_token"] == "ref1"
    # The app token has its own refresh; it never feeds the OpenAPI 401 decision.
    assert limiter.rejected == 0

    # A second 401 right after a refresh is final: one refresh, no loop.
    with pytest.raises(ApiAuthError):
        await client.device_meta()
    assert len(_calls(aioclient_mock, "oauth/token")) == 2
    assert len(_calls(aioclient_mock, "getdevice")) == 4


async def test_restart_uses_refresh_and_stored_region(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    saved: list[dict] = []
    stored = {"access_token": "old", "refresh_token": "ref1", "expires_at": 0, "region": "eu"}
    client = AppClient(
        session,
        "me@example.com",
        None,  # a restarted client has no password
        FakeLimiter(),  # type: ignore[arg-type]
        saved.append,
        stored,
    )
    aioclient_mock.post(TOKEN, json={"access_token": "acc2", "expires_in": 7200})
    aioclient_mock.post(DEVICES, json=load_fixture("app_getdevice.json"))
    meta = await client.device_meta()
    assert "AA0000000001" in meta
    assert client.region == "eu"
    assert len(_calls(aioclient_mock, "oauth/token")) == 1
    assert _calls(aioclient_mock, "user/login") == []
    assert _calls(aioclient_mock, "userinfo") == []
    assert saved[-1]["region"] == "eu"
    assert saved[-1]["refresh_token"] == "ref1"


def _stored_client(session, failed: list[bool]) -> AppClient:
    return AppClient(
        session,
        "me@example.com",
        None,
        FakeLimiter(),  # type: ignore[arg-type]
        lambda _tokens: None,
        {"access_token": "old", "refresh_token": "ref1", "expires_at": 0, "region": "eu"},
        lambda: failed.append(True),
    )


@pytest.mark.parametrize("status", [400, 401, 403])
async def test_refused_token_refresh_reports_auth_failed(
    session, aioclient_mock: AiohttpClientMocker, status: int
) -> None:
    failed: list[bool] = []
    client = _stored_client(session, failed)
    aioclient_mock.post(TOKEN, status=status, json={"error": "invalid_grant"})
    with pytest.raises(ApiAuthError):
        await client.device_meta()
    assert failed == [True]


@pytest.mark.parametrize("status", [404, 408, 429, 503])
async def test_failed_token_refresh_without_a_refusal_does_not_ask_for_a_login(
    session, aioclient_mock: AiohttpClientMocker, status: int
) -> None:
    failed: list[bool] = []
    client = _stored_client(session, failed)
    aioclient_mock.post(TOKEN, status=status)
    with pytest.raises(ApiError) as err:
        await client.device_meta()
    assert not isinstance(err.value, ApiAuthError)
    assert failed == []


async def test_parallel_calls_with_the_same_stale_token_refresh_it_once(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = AppClient(
        session,
        "me@example.com",
        None,
        FakeLimiter(),  # type: ignore[arg-type]
        lambda _tokens: None,
        {
            "access_token": "old",
            "refresh_token": "ref1",
            "expires_at": 4_000_000_000,
            "region": "eu",
        },
    )
    fixture = load_fixture("app_getdevice.json")
    both_sent = asyncio.Event()
    retried = asyncio.Event()
    count = 0

    async def devices(method: str, url: URL, data: Any) -> AiohttpClientMockResponse:
        nonlocal count
        count += 1
        number = count
        if number == 1:
            await both_sent.wait()
        elif number == 2:
            both_sent.set()
            # The second 401 arrives after the first call finished its refresh.
            await retried.wait()
        elif number == 3:
            retried.set()
        if number <= 2:
            return AiohttpClientMockResponse(method, url, status=401)
        return AiohttpClientMockResponse(method, url, json=fixture)

    aioclient_mock.post(DEVICES, side_effect=devices)
    _queue(
        aioclient_mock,
        TOKEN,
        (200, {"access_token": "acc2", "expires_in": 7200}),
        (200, {"access_token": "acc3", "expires_in": 7200}),
    )
    first, second = await asyncio.gather(client.device_meta(), client.device_meta())
    assert first == second
    assert len(_calls(aioclient_mock, "oauth/token")) == 1


@pytest.mark.parametrize(
    "reply",
    [
        {"statusCode": 100, "body": {"images": [{"id": 1}]}},
        {"statusCode": 100, "body": {"images": ["no record"]}},
        {"statusCode": 100, "body": [1, 2]},
    ],
)
async def test_an_album_reply_of_another_shape_is_an_api_error(
    session, aioclient_mock: AiohttpClientMocker, reply: dict[str, Any]
) -> None:
    client = _client(session, [])
    _mock_login(aioclient_mock)
    aioclient_mock.post(DEVICES, json=load_fixture("app_getdevice.json"))
    aioclient_mock.post(IMAGES, json=reply)
    await client.login()
    with pytest.raises(ApiError, match="unexpected reply"):
        await client.list_album("aa0000000002")


@pytest.mark.parametrize("body", [[1, 2], {"Items": ["no record"]}, {"Items": {"a": 1}}])
async def test_a_device_list_reply_of_another_shape_is_an_api_error(
    session, aioclient_mock: AiohttpClientMocker, body: Any
) -> None:
    client = _client(session, [])
    _mock_login(aioclient_mock)
    aioclient_mock.post(DEVICES, json={"statusCode": 100, "body": body})
    await client.login()
    with pytest.raises(ApiError, match="unexpected reply"):
        await client.device_meta()
    with pytest.raises(ApiError, match="unexpected reply"):
        await client.list_album("aa0000000002")


async def test_an_unknown_frame_error_does_not_name_the_serial(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = _client(session, [])
    _mock_login(aioclient_mock)
    aioclient_mock.post(DEVICES, json={"statusCode": 100, "body": {"Items": []}})
    await client.login()
    with pytest.raises(ApiError) as err:
        await client.list_album("aa0000000002")
    assert "AA0000000002" not in str(err.value).upper()


async def test_login_without_password_is_an_auth_error(session) -> None:
    client = AppClient(
        session,
        "me@example.com",
        None,
        FakeLimiter(),
        lambda _t: None,  # type: ignore[arg-type]
    )
    with pytest.raises(ApiAuthError):
        await client.login()


@pytest.mark.parametrize(
    "reply",
    [
        {"statusCode": 400, "message": "wrong password"},
        {"statusCode": 6000, "message": "verify code required"},
        {"statusCode": 100, "body": {}},
    ],
)
async def test_2fa_or_bad_password_raises_auth(
    session, aioclient_mock: AiohttpClientMocker, reply: dict
) -> None:
    client = _client(session, [])
    aioclient_mock.post(LOGIN, json=reply)
    with pytest.raises(ApiAuthError):
        await client.login()


async def test_verification_code_demand_is_reported_as_two_factor(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = _client(session, [])
    aioclient_mock.post(LOGIN, json={"statusCode": 6000, "message": "verify code required"})
    with pytest.raises(ApiTwoFactorError):
        await client.login()


async def test_wrong_password_is_not_two_factor(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = _client(session, [])
    aioclient_mock.post(LOGIN, json={"statusCode": 400, "message": "wrong password"})
    with pytest.raises(ApiAuthError) as err:
        await client.login()
    assert not isinstance(err.value, ApiTwoFactorError)


async def test_login_http_401_raises_auth(session, aioclient_mock: AiohttpClientMocker) -> None:
    client = _client(session, [])
    aioclient_mock.post(LOGIN, status=401)
    with pytest.raises(ApiAuthError):
        await client.login()


class BudgetLimiter(FakeLimiter):
    """A limiter whose app share is used up."""

    async def acquire(self, kind: str) -> None:
        raise ApiBudgetError("app share used up")


async def test_login_budget_error_passes_through(session) -> None:
    client = _client(session, [], BudgetLimiter())
    with pytest.raises(ApiBudgetError):
        await client.login()


async def test_device_meta_budget_error_passes_through(session) -> None:
    client = _client(session, [], BudgetLimiter())
    with pytest.raises(ApiBudgetError):
        await client.device_meta()


@pytest.mark.parametrize("status", [500, 503, 429])
async def test_login_http_error_status_is_unavailable(
    session, aioclient_mock: AiohttpClientMocker, status: int
) -> None:
    limiter = FakeLimiter()
    client = _client(session, [], limiter)
    aioclient_mock.post(LOGIN, status=status)
    with pytest.raises(ApiUnavailableError):
        await client.login()
    assert limiter.refused == [status]


async def test_app_refusal_blocks_next_call_with_real_limiter(
    hass, session, aioclient_mock: AiohttpClientMocker, freezer
) -> None:
    """After a 503 the next app call is refused locally, without an HTTP request."""
    limiter = RequestLimiter(hass, daily_share=100)
    client = _client(session, [], limiter)  # type: ignore[arg-type]
    aioclient_mock.post(LOGIN, status=503)
    with pytest.raises(ApiUnavailableError):
        await client.login()
    with pytest.raises(ApiUnavailableError):
        await client.login()
    assert aioclient_mock.call_count == 1
    freezer.tick(APP_BLOCK + timedelta(seconds=1))
    aioclient_mock.clear_requests()
    _mock_login(aioclient_mock)
    await client.login()
    assert client.region == "eu"


async def test_login_client_error_is_unavailable(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    client = _client(session, [])
    aioclient_mock.post(LOGIN, exc=ClientError("boom"))
    with pytest.raises(ApiUnavailableError):
        await client.login()


@pytest.mark.parametrize("region", ["evil.example/x", "e u", "e", "eu.attacker", "123456789"])
async def test_region_that_is_no_plain_word_is_refused(
    session, aioclient_mock: AiohttpClientMocker, region: str
) -> None:
    client = _client(session, [], FakeLimiter())
    aioclient_mock.post(LOGIN, json=_tokens())
    aioclient_mock.post(USERINFO, json={"statusCode": 100, "body": {"botRegion": region}})
    with pytest.raises(ApiError):
        await client.login()
    assert client.region is None
