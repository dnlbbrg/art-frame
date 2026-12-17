"""The trash empties itself: images past the retention go without anyone calling purge."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.library import Library
from tests.module_fakes import Spy, config_dir, devices_mock, make_entry, mock_deps, spy
from tests.panel_support import png

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]


async def _setup(hass: HomeAssistant) -> Any:
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    return entry


async def test_trash_older_than_retention_is_purged_daily(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    devices_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    entry = await _setup(hass)
    library = entry.runtime_data.library
    image = await library.add(png((10, 120, 30)), title=None, source="u")
    folder = library._dir(image.id)
    await library.trash(image.id)
    assert folder.exists()

    freezer.tick(timedelta(days=29))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    assert folder.exists(), "purged before the retention ended"

    freezer.tick(timedelta(days=2))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not folder.exists()


async def test_purge_runs_once_at_setup(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    devices_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    entry = await _setup(hass)
    library = entry.runtime_data.library
    image = await library.add(png((200, 120, 30)), title=None, source="u")
    folder = library._dir(image.id)
    await library.trash(image.id)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    freezer.tick(timedelta(days=31))
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done(wait_background_tasks=True)
    assert not folder.exists()


async def test_unload_stops_the_daily_purge(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    devices_mock: AiohttpClientMocker,
    freezer: FrozenDateTimeFactory,
) -> None:
    entry = await _setup(hass)
    library = entry.runtime_data.library
    image = await library.add(png((20, 20, 200)), title=None, source="u")
    folder = library._dir(image.id)
    await library.trash(image.id)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    freezer.tick(timedelta(days=31))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    assert folder.exists()


async def test_a_long_purge_neither_delays_the_start_nor_the_unload(
    hass: HomeAssistant,
    spy: Spy,
    config_dir: Any,
    devices_mock: AiohttpClientMocker,
) -> None:
    entry = await _setup(hass)
    library = entry.runtime_data.library
    image = await library.add(png((30, 30, 190)), title=None, source="u")
    await library.trash(image.id)
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()

    reached = asyncio.Event()

    async def never_done(self: Library) -> bool:
        reached.set()
        await asyncio.Event().wait()
        return True

    with patch.object(Library, "purge_trash", never_done):
        async with asyncio.timeout(5):
            assert await hass.config_entries.async_setup(entry.entry_id)
            await hass.async_block_till_done()
            assert reached.is_set()
            assert await hass.config_entries.async_unload(entry.entry_id)
