"""Diagnostics redact every secret."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import replace
import json
from unittest.mock import AsyncMock, patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.components.diagnostics import get_diagnostics_for_config_entry
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker
from syrupy.assertion import SnapshotAssertion

from custom_components.artframe_studio.const import CONF_APP_EMAIL, CONF_APP_PASSWORD
from custom_components.artframe_studio.diagnostics import async_get_config_entry_diagnostics
from custom_components.artframe_studio.models import DeliveryPhase, FrameStatus, ReportedImage
from tests.module_fakes import (
    DEVICES_URL,
    SECRET,
    TOKEN,
    Spy,
    config_dir,
    devices_mock,
    make_entry,
    mock_deps,
    spy,
)

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]

SIGNED = (
    "https://bucket.s3.amazonaws.com/user-uuid-1234/AA0000000003/main/x.jpg"
    "?X-Amz-Algorithm=AWS4&X-Amz-Credential=AKIDSECRET&X-Amz-Signature=deadbeef&x-id=GetObject"
)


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


async def _entry(hass: HomeAssistant):
    entry = make_entry(**{CONF_APP_EMAIL: "me@example.com", CONF_APP_PASSWORD: "hunter2"})
    entry.add_to_hass(hass)
    with patch("custom_components.artframe_studio.api.app.AppClient.login", new=AsyncMock()):
        await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    status = FrameStatus(
        "AA0000000003",
        True,
        80,
        0,
        "V1",
        ReportedImage("user-uuid-1234/AA0000000003/main/x.jpg", SIGNED, dt_util.utcnow()),
        dt_util.utcnow(),
    )
    for coordinator in entry.runtime_data.coordinators.values():
        coordinator.data = status
    queue = entry.runtime_data.queues["AA0000000003"]
    failed = replace(
        await queue.submit("img", priority=0, source="test"),
        phase=DeliveryPhase.FAILED,
        error=f"download of {SIGNED} failed",
    )
    queue.history = lambda: [failed]
    return entry


async def test_diagnostics_are_redacted(
    hass: HomeAssistant,
    spy: Spy,
    config_dir,
    devices_mock: AiohttpClientMocker,
    snapshot: SnapshotAssertion,
    freezer: FrozenDateTimeFactory,
) -> None:
    freezer.move_to("2026-12-10T12:00:00+00:00")
    entry = await _entry(hass)
    frames = entry.runtime_data.frames
    for device_id, frame in list(frames.items()):
        frames[device_id] = replace(frame, area_id="kids_room", label_ids=["night_owl"])
    data = await async_get_config_entry_diagnostics(hass, entry)
    text = json.dumps(data, default=str)
    for secret in (
        "kids_room",
        "night_owl",
        TOKEN,
        SECRET,
        "me@example.com",
        "hunter2",
        "AKIDSECRET",
        "deadbeef",
        "user-uuid-1234",
        # The device id is the frame's serial (its MAC address).
        "AA000000000",
        # Frame names say where people live.
        "Living Room",
        "Office",
        "Hallway",
        "Bedroom",
    ):
        assert secret not in text
    for frame in data["frames"]:
        assert frame["name"] == "**REDACTED**"
        assert frame["area_id"] == "**REDACTED**"
        assert frame["label_ids"] == "**REDACTED**"
    assert set(data["versions"]) == {"version", "bundle", "ha_version"}
    assert [f["device_id"] for f in data["frames"]] == ["frame_1", "frame_2", "frame_3", "frame_4"]
    assert "download of **REDACTED** failed" in text
    assert data["entry"]["data"] == {"token": "**REDACTED**", "secret": "**REDACTED**"}
    assert data["budget"]["share"] == 5000
    assert data["app"] == {
        "configured": True,
        "connected": True,
        "connection": "ok",
        "tokens": {},
    }
    assert len(data["frames"]) == 4
    # The versions change with every build and release; their shape is checked above.
    assert {k: v for k, v in data.items() if k != "versions"} == snapshot


async def test_diagnostics_redacts_tokens(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    entry = await _entry(hass)
    entry.runtime_data.app_tokens.update(
        {"access_token": "fake-access-1", "refresh_token": "fake-refresh-1", "region": "eu"}
    )
    data = await async_get_config_entry_diagnostics(hass, entry)
    text = json.dumps(data, default=str)
    assert "fake-access-1" not in text
    assert "fake-refresh-1" not in text
    assert "me@example.com" not in text
    assert data["app"]["tokens"] == {
        "access_token": "**REDACTED**",
        "refresh_token": "**REDACTED**",
        "region": "eu",
    }


async def test_diagnostics_via_http_endpoint(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker, hass_client
) -> None:
    entry = await _entry(hass)
    data = await get_diagnostics_for_config_entry(hass, hass_client, entry)
    assert TOKEN not in json.dumps(data)


async def test_diagnostics_of_an_entry_that_is_not_loaded(
    hass: HomeAssistant, spy: Spy, config_dir, aioclient_mock: AiohttpClientMocker, hass_client
) -> None:
    aioclient_mock.get(DEVICES_URL, status=503)
    entry = make_entry(**{CONF_APP_EMAIL: "me@example.com"})
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY
    data = await get_diagnostics_for_config_entry(hass, hass_client, entry)
    assert data["state"] == "setup_retry"
    assert data["reason"] == entry.reason
    assert data["entry"] == {
        "data": {"token": "**REDACTED**", "secret": "**REDACTED**"},
        "options": {"app_email": "**REDACTED**"},
    }
    assert set(data["versions"]) == {"version", "bundle", "ha_version"}
    text = json.dumps(data)
    assert TOKEN not in text and SECRET not in text and "me@example.com" not in text
