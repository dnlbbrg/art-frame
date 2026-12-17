"""Shared rig of the tests that send a picture to a full frame."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiUnavailableError
from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.models import Delivery

from .delivery_support import Env
from .fakes import FakeLimiter, frame_info, pattern

LOST = ApiUnavailableError("HTTP 502")


async def eviction_rig(
    hass: HomeAssistant, tmp_path: Path, mock: AiohttpClientMocker, generation: int, count: int = 10
) -> Env:
    env = Env(hass, tmp_path, mock)
    env.info = frame_info(generation=generation)
    env.frame.generation = generation
    env.coordinator = FrameCoordinator(hass, None, env.info, env.openapi, FakeLimiter())  # type: ignore[arg-type]
    await env.library.load()
    for _ in range(count):
        env.frame.show(pattern(100 + env.frame.next_id, (90, 120)))
    await env.coordinator.async_refresh()
    env.build_queue(app=True)
    return env


@pytest.fixture(name="make")
def eviction_env(hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker) -> Any:
    async def make(generation: int, count: int = 10) -> Env:
        return await eviction_rig(hass, tmp_path, aioclient_mock, generation, count)

    return make


async def send_one(env: Env) -> Delivery:
    delivery = await env.send(1)
    await env.settle()
    return env.get(delivery)


def album_ids(env: Env) -> list[int]:
    return sorted(e["id"] for e in env.frame.album)


def index_of(env: Env, album_id: int) -> int:
    return next(e["index"] for e in env.frame.album if e["id"] == album_id)


def lists_fail_once(env: Env, when: Callable[[], bool], error: Exception = LOST) -> Any:
    """Fail every listing from the moment ``when`` holds."""
    real = env.queue._app.list_album

    async def answer(device_id: str) -> Any:
        if when():
            raise error
        return await real(device_id)

    return patch.object(env.queue._app, "list_album", answer)
