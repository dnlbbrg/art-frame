"""Shared fakes and helpers of the app API client tests."""

from __future__ import annotations

from typing import Any

from pytest_homeassistant.test_util.aiohttp import (
    AiohttpClientMocker,
    AiohttpClientMockResponse,
)
from yarl import URL

from custom_components.artframe_studio.api.app import AppClient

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
