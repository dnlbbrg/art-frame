"""SwitchBot answers 401 at the account limit: one decision point, every path follows it.

Matrix: (light, heavy, foreign usage, and a token that never worked) x (setup, poll, delivery
command, config flow check). Plus: a revoked token still reaches reauth after the block window,
and a 429 stops every request until its Retry-After has passed.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.test_util.aiohttp import (
    AiohttpClientMocker,
    AiohttpClientMockResponse,
)
from yarl import URL

from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiLimitError,
)
from custom_components.artframe_studio.api.limiter import BLOCK_BUFFER, RequestLimiter
from custom_components.artframe_studio.api.openapi import (
    BASE_URL,
    OpenApiClient,
    token_fingerprint,
)
from custom_components.artframe_studio.config_flow import openapi_error_key
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.discovery import async_discover
from tests.conftest import load_fixture
from tests.fakes import frame_info
from tests.module_fakes import (
    DEVICES_URL,
    TOKEN,
    Spy,
    config_dir,
    make_entry,
    mock_deps,
    spy,
)

__all__ = ["config_dir", "mock_deps", "spy"]

SHARE = 5000
USAGES = ("light", "heavy", "foreign", "never")
LIMIT_EXPECTED = {"light": True, "heavy": True, "foreign": True, "never": False}
KEY = "artframe_studio.limiter"


def _seed(hass_storage: dict[str, Any], usage: str) -> None:
    """Persist the limiter state of one usage scenario.

    light: few of our calls, the token worked an hour ago. heavy: most of our share used, no
    success stamp (an older version wrote none). foreign: our counter is at zero (other
    integrations used the account), the token worked three hours ago. never: nothing known.
    """
    now = dt_util.utcnow()
    used = {"light": 40, "heavy": 4200, "foreign": 0, "never": 0}[usage]
    data: dict[str, Any] = {
        "day": dt_util.now().date().isoformat(),
        "used": used,
        "share": SHARE,
        "by_kind": {"status": used, "command": 0, "confirm": 0},
    }
    if usage in ("light", "foreign"):
        ago = timedelta(hours=1 if usage == "light" else 3)
        data["last_success"] = {token_fingerprint(TOKEN): (now - ago).isoformat()}
    hass_storage[KEY] = {"version": 1, "key": KEY, "data": data}


@pytest.mark.parametrize("usage", USAGES)
async def test_setup(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Any,
    aioclient_mock: AiohttpClientMocker,
    usage: str,
) -> None:
    _seed(hass_storage, usage)
    aioclient_mock.get(DEVICES_URL, status=401)
    entry = make_entry(daily_share=SHARE)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    flows = hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "budget_exhausted")
    if LIMIT_EXPECTED[usage]:
        assert entry.state is ConfigEntryState.SETUP_RETRY
        assert flows == []
        assert issue is not None
    else:
        assert entry.state is ConfigEntryState.SETUP_ERROR
        assert [f["context"]["source"] for f in flows] == ["reauth"]


@pytest.mark.parametrize("usage", USAGES)
async def test_poll(
    hass: HomeAssistant,
    mock_deps: None,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    usage: str,
) -> None:
    _seed(hass_storage, usage)
    entry = make_entry()
    entry.add_to_hass(hass)
    frame = frame_info()
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    coordinator = FrameCoordinator(hass, entry, frame, openapi, limiter)
    url = f"{BASE_URL}/devices/{frame.device_id}/status"
    aioclient_mock.get(url, status=401)
    await coordinator.async_refresh()
    await hass.async_block_till_done()
    assert not coordinator.last_update_success
    flows = hass.config_entries.flow.async_progress_by_handler(DOMAIN)
    cause = coordinator.last_exception.__cause__ if coordinator.last_exception else None
    if LIMIT_EXPECTED[usage]:
        assert isinstance(cause, ApiLimitError)
        assert flows == []
        # The next poll waits out the block and sends nothing.
        calls = aioclient_mock.call_count
        await coordinator.async_refresh()
        assert aioclient_mock.call_count == calls
    else:
        assert isinstance(cause, ApiAuthError)
        assert [f["context"]["source"] for f in flows] == ["reauth"]


@pytest.mark.parametrize("usage", USAGES)
async def test_delivery_command(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    usage: str,
) -> None:
    _seed(hass_storage, usage)
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    aioclient_mock.post(f"{BASE_URL}/devices/AA0000000001/commands", status=401)
    expected = ApiLimitError if LIMIT_EXPECTED[usage] else ApiAuthError
    with pytest.raises(expected) as err:
        await openapi.upload("AA0000000001", b"\xff\xd8jpeg")
    # The delivery queue holds a budget error and retries later, instead of failing the job.
    assert isinstance(err.value, ApiBudgetError) is LIMIT_EXPECTED[usage]


@pytest.mark.parametrize("usage", USAGES)
async def test_config_flow_check(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    usage: str,
) -> None:
    _seed(hass_storage, usage)
    aioclient_mock.get(DEVICES_URL, status=401)
    with pytest.raises((ApiAuthError, ApiBudgetError)) as err:
        await async_discover(hass, TOKEN, "secret")
    expected = "account_limit" if LIMIT_EXPECTED[usage] else "invalid_auth"
    assert openapi_error_key(err.value) == expected


async def test_revoked_token_reaches_reauth_after_the_window(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to(dt_util.start_of_local_day() + timedelta(hours=10))
    start = dt_util.now().date()
    _seed(hass_storage, "light")
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    aioclient_mock.get(DEVICES_URL, status=401)
    waits = []
    for _ in range(3):
        with pytest.raises(ApiLimitError) as err:
            await openapi.list_devices()
        waits.append(err.value.retry_after)
        # Nothing goes out while blocked.
        calls = aioclient_mock.call_count
        with pytest.raises(ApiLimitError):
            await openapi.list_devices()
        assert aioclient_mock.call_count == calls
        freezer.tick(timedelta(seconds=err.value.retry_after + 1))
    assert waits[0] == pytest.approx(15 * 60, abs=2)
    assert waits[1] == pytest.approx(60 * 60, abs=2)
    # The third wait ends at local midnight plus the buffer; the token is still refused.
    assert dt_util.now() > dt_util.start_of_local_day(start + timedelta(days=1)) + BLOCK_BUFFER
    with pytest.raises(ApiAuthError):
        await openapi.list_devices()


async def test_429_blocks_until_retry_after(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to(dt_util.start_of_local_day() + timedelta(hours=10))
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    aioclient_mock.get(DEVICES_URL, status=429, headers={"Retry-After": "120"})
    with pytest.raises(ApiLimitError) as err:
        await openapi.list_devices()
    assert err.value.cause == "429"
    assert err.value.retry_after == pytest.approx(120, abs=1)
    assert openapi_error_key(err.value) == "rate_limited"
    assert limiter.usage_snapshot()["state"] == "blocked"
    calls = aioclient_mock.call_count
    for _ in range(3):
        with pytest.raises(ApiLimitError):
            await openapi.status("AA0000000001")
    assert aioclient_mock.call_count == calls
    freezer.tick(timedelta(seconds=121))
    aioclient_mock.clear_requests()
    aioclient_mock.get(DEVICES_URL, json={"statusCode": 100, "body": {"deviceList": []}})
    assert await openapi.list_devices() == []
    assert limiter.usage_snapshot()["state"] == "ok"


async def test_budget_repair_follows_the_block_and_the_day(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    aioclient_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to(dt_util.start_of_local_day() + timedelta(hours=10))
    aioclient_mock.get(DEVICES_URL, json=load_fixture("openapi_devices.json"))
    entry = make_entry(daily_share=SHARE)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    limiter = entry.runtime_data.limiter
    issues = ir.async_get(hass)
    assert issues.async_get_issue(DOMAIN, "budget_exhausted") is None
    limiter.note_upstream_refusal("429", 600)
    await hass.async_block_till_done()
    assert issues.async_get_issue(DOMAIN, "budget_exhausted") is not None
    limiter.record_success(token_fingerprint(TOKEN))
    await hass.async_block_till_done()
    assert issues.async_get_issue(DOMAIN, "budget_exhausted") is None


def _in_flight(
    aioclient_mock: AiohttpClientMocker, frames: list[str], replies: list[dict[str, Any]]
) -> None:
    """Answer every frame's status only once all calls are on the wire."""
    arrived = asyncio.Event()
    waiting: list[str] = []

    async def answer(method: str, url: URL, data: Any) -> AiohttpClientMockResponse:
        waiting.append(url.path)
        if len(waiting) == len(frames):
            arrived.set()
        await arrived.wait()
        return AiohttpClientMockResponse(method, url, **replies[waiting.index(url.path)])

    for frame in frames:
        aioclient_mock.get(f"{BASE_URL}/devices/{frame}/status", side_effect=answer)


@pytest.mark.parametrize("refusal", ["429", "401"])
async def test_parallel_refusals_of_one_burst_are_one_step_of_the_ladder(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    aioclient_mock: AiohttpClientMocker,
    refusal: str,
) -> None:
    _seed(hass_storage, "light")
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    frames = ["AA0000000001", "AA0000000002", "AA0000000003"]
    _in_flight(aioclient_mock, frames, [{"status": int(refusal)}] * 3)
    results = await asyncio.gather(*(openapi.status(f) for f in frames), return_exceptions=True)
    assert all(isinstance(r, ApiLimitError) for r in results)
    assert [round(r.retry_after, -1) for r in results if isinstance(r, ApiLimitError)] == [900] * 3
    assert limiter._refusals == 1
    assert limiter.blocked_for() == pytest.approx(15 * 60, abs=2)


async def test_a_reply_sent_before_a_429_keeps_the_block(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
) -> None:
    limiter = RequestLimiter(hass, SHARE)
    openapi = OpenApiClient(async_get_clientsession(hass), TOKEN, "secret", limiter)
    frames = ["AA0000000001", "AA0000000002"]
    ok = {"json": {"statusCode": 100, "body": {"battery": 80}}}
    refused = {"status": 429, "headers": {"Retry-After": "600"}}
    _in_flight(aioclient_mock, frames, [ok, refused])
    results = await asyncio.gather(*(openapi.status(f) for f in frames), return_exceptions=True)
    assert isinstance(results[1], ApiLimitError)
    assert limiter.blocked_for() == pytest.approx(600, abs=2)
    assert limiter.usage_snapshot()["state"] == "blocked"
