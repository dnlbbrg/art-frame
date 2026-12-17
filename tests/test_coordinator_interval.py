"""The poll interval follows the limiter after every poll, a failed one included."""

from __future__ import annotations

from datetime import timedelta

from homeassistant.core import HomeAssistant
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiUnavailableError

from .fakes import FakeFrame, FakeLimiter
from .test_coordinator import _coordinator


async def test_interval_follows_limiter_while_polls_fail(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """An outage after an active-tier poll must not keep polling at the active interval."""
    limiter = FakeLimiter()
    limiter.interval = timedelta(minutes=5)
    coordinator = _coordinator(hass, FakeFrame(aioclient_mock), limiter)
    await coordinator.async_refresh()
    assert coordinator.update_interval == timedelta(minutes=5)

    async def unavailable(device_id: str, kind: str = "status") -> None:
        raise ApiUnavailableError("5xx")

    coordinator._openapi.status = unavailable  # type: ignore[method-assign]
    limiter.interval = timedelta(minutes=15)
    await coordinator.async_refresh()
    assert not coordinator.last_update_success
    assert coordinator.update_interval == timedelta(minutes=15)
    limiter.interval = timedelta(minutes=30)
    await coordinator.async_refresh()
    assert coordinator.update_interval == timedelta(minutes=30)
