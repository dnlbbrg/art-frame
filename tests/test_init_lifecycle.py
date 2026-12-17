"""Setup order and what a setup leaves behind when it stops: workers, platforms, stale devices."""

from __future__ import annotations

from unittest.mock import patch

from homeassistant.config_entries import ConfigEntries, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio import async_remove_config_entry_device
from custom_components.artframe_studio.const import DOMAIN
from tests.module_fakes import (
    FakeQueue,
    Spy,
    config_dir,
    devices_mock,
    mock_deps,
    platforms,
    setup_integration,
    spy,
)

__all__ = ["config_dir", "devices_mock", "mock_deps", "platforms", "spy"]


async def test_the_scheduler_ticks_only_after_every_queue_loaded(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    await setup_integration(hass)
    assert spy.scheduler is not None
    assert spy.scheduler.queues_resumed_at_start == [True] * 4


async def test_a_setup_that_fails_late_unloads_its_platforms_and_can_reload(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    unload = ConfigEntries.async_unload_platforms
    unload.reset_mock()  # type: ignore[attr-defined]
    with patch.object(FakeQueue, "resume_after_restart", side_effect=KeyError("phase")):
        entry = await setup_integration(hass)
    assert entry.state is ConfigEntryState.SETUP_ERROR
    # Without this the entity platforms stay registered and the retry cannot add entities.
    assert unload.await_count == 1  # type: ignore[attr-defined]
    assert spy.active == 0
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED


async def test_only_the_device_of_a_frame_the_account_dropped_can_be_deleted(
    hass: HomeAssistant, spy: Spy, config_dir, devices_mock: AiohttpClientMocker
) -> None:
    entry = await setup_integration(hass)
    registry = dr.async_get(hass)

    def device(identifier: str) -> dr.DeviceEntry:
        return registry.async_get_or_create(
            config_entry_id=entry.entry_id, identifiers={(DOMAIN, identifier)}
        )

    assert not await async_remove_config_entry_device(hass, entry, device(entry.entry_id))
    assert not await async_remove_config_entry_device(hass, entry, device("AA0000000001"))
    assert await async_remove_config_entry_device(hass, entry, device("AA0000000099"))
    # Not loaded: the listed frames are not known, so no device goes.
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert not await async_remove_config_entry_device(hass, entry, device("AA0000000099"))
