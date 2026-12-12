"""Shared setup of the action tests: frame ids, the loaded entry and the call helpers."""

from __future__ import annotations

from collections.abc import Iterator
import io
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from PIL import Image
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import DOMAIN
from tests.module_fakes import Spy, config_dir, devices_mock, make_entry, mock_deps, spy

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]

GEN2 = "AA0000000003"
GEN1 = "AA0000000001"


def png(color: tuple[int, int, int] = (200, 10, 10)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (60, 80), color).save(out, "PNG")
    return out.getvalue()


@pytest.fixture(autouse=True)
def platforms() -> Iterator[None]:
    with (
        patch(
            "homeassistant.config_entries.ConfigEntries.async_forward_entry_setups",
            new=AsyncMock(),
        ),
        patch(
            "homeassistant.config_entries.ConfigEntries.async_unload_platforms",
            new=AsyncMock(return_value=True),
        ),
    ):
        yield


@pytest.fixture
async def entry(hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker):
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    registry = dr.async_get(hass)
    for device_id in entry.runtime_data.frames:
        registry.async_get_or_create(
            config_entry_id=entry.entry_id,
            identifiers={(DOMAIN, device_id)},
            name=device_id,
        )
    return entry


def _device(hass: HomeAssistant, frame_id: str) -> str:
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    device = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, frame_id), entry.entry_id)
    assert device is not None
    return device.id


async def _call(hass: HomeAssistant, name: str, data: dict[str, Any], **kwargs: Any) -> Any:
    return await hass.services.async_call(
        DOMAIN, name, data, blocking=True, return_response=True, **kwargs
    )
