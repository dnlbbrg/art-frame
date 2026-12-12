"""Tests for the read-only app API client."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from aiohttp import ClientError
from homeassistant.helpers.aiohttp_client import async_get_clientsession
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

LOGIN = "https://account.api.switchbot.net/account/api/v1/user/login"
USERINFO = "https://account.api.switchbot.net/account/api/v1/user/userinfo"
TOKEN = "https://account.api.switchbot.net/merchant/v1/oauth/token"
DEVICES = "https://wonderlabs.eu.api.switchbot.net/wonder/device/v3/getdevice"
IMAGES = "https://wonderlabs.eu.api.switchbot.net/device/artframe/api/v1/images/list"


class FakeLimiter:
    """Counts calls like the real RequestLimiter."""

    def __init__(self) -> None:
        self.acquired: list[str] = []
        self.rejected = 0
        self.refused: list[int] = []

    async def acquire(self, kind: str) -> None:
        self.acquired.append(kind)

    def record_401(self) -> None:
        self.rejected += 1

    def note_app_refusal(self, status: int) -> None:
        self.refused.append(status)


def _tokens(access: str = "acc1") -> dict[str, Any]:
    return {
        "statusCode": 100,
        "body": {"access_token": access, "refresh_token": "ref1", "expires_in": 7200},
    }


@pytest.fixture
async def session(hass, aioclient_mock):
    return async_get_clientsession(hass)


def _queue(mocker: AiohttpClientMocker, url: str, *replies: tuple[int, Any]) -> None:
    """Answer successive calls to `url` with the given (status, json) replies."""
    pending = list(replies)

    async def answer(method: str, called: URL, data: Any) -> AiohttpClientMockResponse:
        status, payload = pending.pop(0)
        return AiohttpClientMockResponse(method, called, status=status, json=payload)

    mocker.post(url, side_effect=answer)


def _client(session, saved: list[dict], limiter: FakeLimiter | None = None) -> AppClient:
    return AppClient(
        session,
        "me@example.com",
        "pw",
        limiter or FakeLimiter(),  # type: ignore[arg-type]
        saved.append,
    )


def _mock_login(m: AiohttpClientMocker) -> None:
    m.post(LOGIN, json=_tokens())
    m.post(USERINFO, json={"statusCode": 100, "body": {"botRegion": "eu"}})


def _calls(m: AiohttpClientMocker, suffix: str) -> list[Any]:
    return [c for c in m.mock_calls if c[1].path.endswith(suffix)]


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


async def test_refresh_failure_reports_auth_failed(
    session, aioclient_mock: AiohttpClientMocker
) -> None:
    failed: list[bool] = []
    client = AppClient(
        session,
        "me@example.com",
        None,
        FakeLimiter(),  # type: ignore[arg-type]
        lambda _tokens: None,
        {"access_token": "old", "refresh_token": "ref1", "expires_at": 0, "region": "eu"},
        lambda: failed.append(True),
    )
    aioclient_mock.post(TOKEN, status=401)
    with pytest.raises(ApiAuthError):
        await client.device_meta()
    assert failed == [True]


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
