"""Fixtures of the SwitchBot API client tests."""

from __future__ import annotations

from aiohttp import ClientSession
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker


@pytest.fixture
async def session(hass: HomeAssistant, aioclient_mock: AiohttpClientMocker) -> ClientSession:
    """Return the Home Assistant client session with the HTTP mock in place."""
    return async_get_clientsession(hass)
