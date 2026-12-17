"""A device list reply without a list is not "no frames": the entry starts from what it saved."""

from __future__ import annotations

import json
from pathlib import Path
import re
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryNotReady
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import (
    ApiBudgetError,
    ApiClockSkewError,
    ApiLimitError,
    ApiUnavailableError,
)
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.device_list import _list_devices
from tests.conftest import load_fixture
from tests.module_fakes import (
    DEVICES_URL,
    Spy,
    config_dir,
    mock_deps,
    platforms,
    setup_integration,
    spy,
)

__all__ = ["config_dir", "mock_deps", "platforms", "spy"]

NO_DEVICE_LIST = [
    {"statusCode": 100, "message": "success"},
    {"statusCode": 100, "body": None},
    {"statusCode": 100, "body": {"deviceList": None}},
]


@pytest.mark.parametrize("reply", NO_DEVICE_LIST)
async def test_a_device_reply_without_a_list_keeps_the_saved_frames(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir,
    aioclient_mock: AiohttpClientMocker,
    reply: dict[str, Any],
) -> None:
    devices = load_fixture("openapi_devices.json")["body"]["deviceList"]
    frames = [d for d in devices if "Art Frame" in d["deviceType"]]
    saved = {
        d["deviceId"]: {"cloud": {"name": d["deviceName"], "type": d["deviceType"]}} for d in frames
    }
    hass_storage[f"{DOMAIN}.frame_settings"] = {
        "version": 1,
        "key": f"{DOMAIN}.frame_settings",
        "data": saved,
    }
    aioclient_mock.get(DEVICES_URL, json=reply)
    entry = await setup_integration(hass)
    assert entry.state is ConfigEntryState.LOADED
    assert set(entry.runtime_data.frames) == set(saved)
    assert hass_storage[f"{DOMAIN}.frame_settings"]["data"] == saved


@pytest.mark.parametrize("reply", NO_DEVICE_LIST)
async def test_a_device_reply_without_a_list_and_no_saved_frames_retries(
    hass: HomeAssistant,
    spy: Spy,
    config_dir,
    aioclient_mock: AiohttpClientMocker,
    reply: dict[str, Any],
) -> None:
    aioclient_mock.get(DEVICES_URL, json=reply)
    entry = await setup_integration(hass)
    assert entry.state is ConfigEntryState.SETUP_RETRY


def _translated(key: str) -> dict[str, str]:
    """The text of one exception key in each language, from the shipped translation files."""
    base = Path(__file__).parent.parent / "custom_components" / DOMAIN / "translations"
    return {
        lang: json.loads((base / f"{lang}.json").read_text())["exceptions"][key]["message"]
        for lang in ("en", "de")
    }


@pytest.mark.parametrize(
    ("error", "key", "placeholders", "retry_after"),
    [
        (ApiClockSkewError(7200), "setup_clock_skew", {"minutes": "120"}, None),
        (ApiLimitError(90), "setup_no_requests", None, 90),
        (ApiBudgetError("used up"), "setup_no_requests", None, None),
        (ApiUnavailableError("timeout"), "setup_cloud_unreachable", None, None),
    ],
)
async def test_the_retry_notice_of_the_integrations_page_is_translated(
    hass: HomeAssistant,
    error: Exception,
    key: str,
    placeholders: dict[str, str] | None,
    retry_after: float | None,
) -> None:
    """The reason a setup retries reaches the person in their language, never as English text.

    Seen failing: the reason was ``f"SwitchBot is not reachable: {err}"``, English for everyone.
    """
    openapi = SimpleNamespace(list_frames=AsyncMock(side_effect=error))
    limiter = SimpleNamespace(used_today=lambda: 5000)
    with pytest.raises(ConfigEntryNotReady) as raised:
        await _list_devices(hass, openapi, limiter, 5000, [])  # type: ignore[arg-type]
    assert raised.value.translation_domain == DOMAIN
    assert raised.value.translation_key == key
    assert raised.value.translation_placeholders == placeholders
    assert raised.value.retry_after == retry_after
    texts = _translated(key)
    for text in texts.values():
        assert set(re.findall(r"{(\w+)}", text)) == set(placeholders or {})
    assert texts["en"] != texts["de"]
