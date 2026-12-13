"""Tests for the offline_since stamp of the frame coordinator."""

from __future__ import annotations

from typing import Any

from homeassistant.const import EVENT_HOMEASSISTANT_FINAL_WRITE
from homeassistant.core import HomeAssistant
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.shown import ShownSinceStore

from .fakes import DEVICE, FakeFrame, FakeLimiter, FakeOpenApi, frame_info, pattern


async def _started(hass: HomeAssistant, frame: FakeFrame) -> FrameCoordinator:
    shown = ShownSinceStore(hass)
    await shown.load((DEVICE,))
    return FrameCoordinator(
        hass,
        None,
        frame_info(generation=2),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        FakeLimiter(),  # type: ignore[arg-type]
        shown=shown,
    )


async def test_offline_since_is_the_first_offline_poll(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    coordinator = await _started(hass, frame)
    await coordinator.async_refresh()
    assert coordinator.data.offline_since is None

    frame.online = False
    await coordinator.async_refresh()
    first = coordinator.data
    assert first.offline_since == first.observed_at

    await coordinator.async_refresh()
    assert coordinator.data.observed_at > first.observed_at
    assert coordinator.data.offline_since == first.offline_since

    frame.online = None
    await coordinator.async_refresh()
    assert coordinator.data.offline_since is None
    frame.online = False
    await coordinator.async_refresh()
    assert coordinator.data.offline_since == coordinator.data.observed_at
    frame.online = True
    await coordinator.async_refresh()
    assert coordinator.data.offline_since is None


async def test_offline_since_survives_a_restart(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, hass_storage: dict[str, Any]
) -> None:
    frame = FakeFrame(aioclient_mock)
    frame.show(pattern(1))
    frame.online = False
    coordinator = await _started(hass, frame)
    await coordinator.async_refresh()
    since = coordinator.data.offline_since
    assert since is not None
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)
    await hass.async_block_till_done()

    restarted = await _started(hass, frame)
    await restarted.async_refresh()
    assert restarted.data.offline_since == since

    # Back online before the next restart: the stored time is dropped.
    frame.online = True
    await restarted.async_refresh()
    hass.bus.async_fire(EVENT_HOMEASSISTANT_FINAL_WRITE)
    await hass.async_block_till_done()
    frame.online = False
    again = await _started(hass, frame)
    await again.async_refresh()
    assert again.data.offline_since == again.data.observed_at
