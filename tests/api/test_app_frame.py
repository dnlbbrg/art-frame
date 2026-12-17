"""The app API calls that read a frame's storage and remove one chosen picture from it."""

from __future__ import annotations

from contextlib import suppress
import re
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.app import AppClient
from custom_components.artframe_studio.api.app_frame import APP_CALLS_KEPT
from custom_components.artframe_studio.api.errors import (
    ApiError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.api.limiter_budget import APP_DAILY_SOFT_CAP

from .app_support import DEVICES, FakeLimiter, _calls, _client, _mock_login, _queue, _tokens

HOST = "https://wonderlabs.eu.api.switchbot.net"
INVOKE = f"{HOST}/command/cmd/api/v1/func/invoke"
STATE = f"{HOST}/device/device/v1/shadow/getByIDs"
DELETE = f"{HOST}/device/artframe/api/v1/images/delete"
SYNCED = f"{HOST}/productbiz/v1/slideshow/syncDeletedImages"
MAC = "AA:00:00:00:00:01"
IDS = {"deviceID": "AA0000000001", "groupID": "G1"}
OK = {"resultCode": 100, "data": {}}
SLOTS = [7, 0, 33, 0, 0, 0, 0, 0, 0, 0]


def state(selected: Any = 7, stored: Any = SLOTS) -> dict[str, Any]:
    return {"resultCode": 100, "data": {"9601": {"value": selected}, "9606": {"value": stored}}}


@pytest.fixture(name="client")
def app_client(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> AppClient:
    _mock_login(aioclient_mock)
    items = [{"device_mac": "AA0000000001", "groupID": "G1"}]
    aioclient_mock.post(DEVICES, json={"statusCode": 100, "body": {"Items": items}})
    return _client(async_get_clientsession(hass), [])


@pytest.fixture(name="waits", autouse=True)
def skipped_waits():
    waits: list[float] = []

    async def pause(seconds: float) -> None:
        waits.append(seconds)

    with patch("custom_components.artframe_studio.api.app_frame._pause", pause):
        yield waits


async def test_the_storage_of_a_gen1_frame(client: AppClient, aioclient_mock) -> None:
    aioclient_mock.post(STATE, json=state())
    storage = await client.frame_storage(MAC)
    assert (storage.selected, storage.stored) == (7, frozenset({7, 33}))
    assert not storage.full
    [call] = _calls(aioclient_mock, "getByIDs")
    assert call[2] == {"deviceID": "AA0000000001", "propertyIDs": [9601, 9606]}


async def test_ten_taken_slots_are_full(client: AppClient, aioclient_mock) -> None:
    aioclient_mock.post(STATE, json=state(stored=list(range(1, 11))))
    assert (await client.frame_storage(MAC)).full


@pytest.mark.parametrize(
    "data",
    [
        {"9601": {"value": 2346}, "9606": {"value": None}},
        {"9601": {"value": 2346}, "9606": None},
        {"9601": {"value": 2346}},
    ],
)
async def test_a_gen2_frame_reports_no_storage_list(client, aioclient_mock, data) -> None:
    aioclient_mock.post(STATE, json={"resultCode": 100, "data": data})
    storage = await client.frame_storage(MAC)
    assert (storage.selected, storage.stored, storage.full) == (2346, None, False)


@pytest.mark.parametrize(
    "reply",
    [
        {"resultCode": 100},
        {"resultCode": 100, "data": {}},
        {"resultCode": 100, "data": {"9606": {"value": SLOTS}}},
        state(selected=None),
        state(selected="7"),
        state(selected=True),
        state(selected=-1),
        state(stored=[]),
        state(stored=[7, 33]),
        state(stored="7"),
        state(stored=["7"] * 10),
        {"resultCode": 190, "message": "no"},
    ],
)
async def test_a_storage_reply_of_another_shape_is_an_error(client, aioclient_mock, reply) -> None:
    aioclient_mock.post(STATE, json=reply)
    with pytest.raises(ApiError):
        await client.frame_storage(MAC)


async def test_a_gen1_wake_and_release(client, aioclient_mock, waits) -> None:
    aioclient_mock.post(INVOKE, json=OK)
    await client.wake_frame(MAC)
    await client.release_image(MAC, 1, 33)
    wake, release = _calls(aioclient_mock, "func/invoke")
    base = {"optSrc": "app", "timeout": 20000, "deviceID": "AA0000000001"}
    for call in (wake, release):
        request_id = call[2]["requestID"]
        assert re.fullmatch(r"[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}", request_id)
        assert call[3]["requestid"] == request_id
        assert call[3]["authorization"] == "acc1"
    assert wake[2] == {**base, "functionID": 9609, "requestID": wake[2]["requestID"]}
    assert release[2] == {
        **base,
        "functionID": 9601,
        "requestID": release[2]["requestID"],
        "params": {"0": 2, "1": 33},
    }
    assert wake[2]["requestID"] != release[2]["requestID"]
    assert waits == [5]


async def test_a_gen2_release(client, aioclient_mock, waits) -> None:
    aioclient_mock.post(INVOKE, json=OK)
    await client.release_image(MAC, 2, 2346)
    [call] = _calls(aioclient_mock, "func/invoke")
    assert call[2] == {
        "optSrc": "app",
        "timeout": 20000,
        "deviceID": "AA0000000001",
        "functionID": 9625,
        "requestID": call[2]["requestID"],
        "params": {"0": 1, "1": [2346]},
    }
    assert waits == []


async def test_a_lost_reply_to_the_wake_does_not_stop_the_release(client, aioclient_mock) -> None:
    _queue(aioclient_mock, INVOKE, (503, {}), (200, OK))
    await client.wake_frame(MAC)
    await client.release_image(MAC, 1, 33)
    functions = [c[2]["functionID"] for c in _calls(aioclient_mock, "func/invoke")]
    assert functions == [9609, 9601]


async def test_a_lost_reply_to_the_release_is_not_sent_again(client, aioclient_mock) -> None:
    _queue(aioclient_mock, INVOKE, (503, {}))
    with pytest.raises(ApiUnavailableError):
        await client.release_image(MAC, 2, 33)
    assert len(_calls(aioclient_mock, "func/invoke")) == 1


async def test_a_renewed_session_keeps_the_request_id(client, aioclient_mock) -> None:
    _queue(aioclient_mock, INVOKE, (401, {}), (200, OK))
    token = "https://account.api.switchbot.net/merchant/v1/oauth/token"
    aioclient_mock.post(token, json=_tokens("acc2")["body"])
    await client.release_image(MAC, 2, 33)
    first, second = _calls(aioclient_mock, "func/invoke")
    assert first[3]["requestid"] == second[3]["requestid"] == second[2]["requestID"]
    assert second[3]["authorization"] == "acc2"


async def test_forget_names_one_index(client, aioclient_mock) -> None:
    aioclient_mock.post(DELETE, json=OK)
    aioclient_mock.post(SYNCED, json=OK)
    await client.forget_image(MAC, 33)
    [delete] = _calls(aioclient_mock, "images/delete")
    [synced] = _calls(aioclient_mock, "syncDeletedImages")
    assert delete[2] == {**IDS, "imageIndexList": [33], "deleteAll": False}
    assert synced[2] == {**IDS, "imageIndexes": [33], "deleteAll": False}


async def test_forget_holds_when_the_slideshow_call_fails(client, aioclient_mock) -> None:
    aioclient_mock.post(DELETE, json=OK)
    aioclient_mock.post(SYNCED, json={"resultCode": 190, "message": "no"})
    await client.forget_image(MAC, 33)


async def test_a_refused_forget_is_an_error(client, aioclient_mock) -> None:
    aioclient_mock.post(DELETE, json={"resultCode": 190, "message": "no"})
    with pytest.raises(ApiError):
        await client.forget_image(MAC, 33)
    assert not _calls(aioclient_mock, "syncDeletedImages")


@pytest.mark.parametrize("index", [0, -1, True, "33", None])
async def test_only_a_real_index_is_ever_sent(client, aioclient_mock, index) -> None:
    for generation in (1, 2):
        with pytest.raises(ValueError):
            await client.release_image(MAC, generation, index)
    with pytest.raises(ValueError):
        await client.forget_image(MAC, index)
    assert not aioclient_mock.mock_calls


async def test_an_unknown_model_gets_no_release(client, aioclient_mock) -> None:
    with pytest.raises(ApiError):
        await client.release_image(MAC, None, 33)
    assert not aioclient_mock.mock_calls


async def test_background_work_leaves_the_last_calls_of_the_day(hass: HomeAssistant) -> None:
    limiter = RequestLimiter(hass, daily_share=2000, reserve=500)
    client = _client(async_get_clientsession(hass), [], limiter)  # type: ignore[arg-type]
    for _ in range(APP_DAILY_SOFT_CAP - APP_CALLS_KEPT - 1):
        await limiter.acquire("app")
    assert client.calls_to_spare
    await limiter.acquire("app")
    assert not client.calls_to_spare


async def test_every_call_is_counted(hass, client, aioclient_mock) -> None:
    limiter = FakeLimiter()
    client._limiter = limiter
    aioclient_mock.post(INVOKE, json=OK)
    aioclient_mock.post(STATE, json=state())
    aioclient_mock.post(DELETE, json=OK)
    aioclient_mock.post(SYNCED, json=OK)
    await client.frame_storage(MAC)
    await client.wake_frame(MAC)
    await client.release_image(MAC, 1, 33)
    await client.forget_image(MAC, 33)
    assert len(limiter.acquired) == len(aioclient_mock.mock_calls)


async def _try(*calls: Any) -> None:
    for call in calls:
        with suppress(ApiUnavailableError):
            await call


@pytest.mark.parametrize(("status", "paused"), [(503, []), (500, []), (429, [429] * 4)])
async def test_only_a_429_of_a_frame_call_pauses_the_app(
    client: AppClient, aioclient_mock, status: int, paused: list[int]
) -> None:
    """A 5xx here must not stop the listings of every frame for a quarter of an hour."""
    limiter = FakeLimiter()
    client._limiter = limiter  # type: ignore[assignment]
    for url in (INVOKE, STATE, DELETE):
        aioclient_mock.post(url, status=status)
    await _try(
        client.wake_frame(MAC),
        client.release_image(MAC, 1, 33),
        client.frame_storage(MAC),
        client.forget_image(MAC, 33),
    )
    assert limiter.refused == paused


async def test_a_5xx_of_a_listing_still_pauses_the_app(client: AppClient, aioclient_mock) -> None:
    limiter = FakeLimiter()
    client._limiter = limiter  # type: ignore[assignment]
    aioclient_mock.post(f"{HOST}/device/artframe/api/v1/images/list", status=503)
    await _try(client.list_album(MAC))
    assert limiter.refused == [503]
