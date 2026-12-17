"""A frame sync that is stopped or cannot read its stores leaves the files and the library alone."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import UnsupportedStorageVersionError
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.coordinator import fetch_bytes
from custom_components.artframe_studio.frame_sync_copy import land_picture
from custom_components.artframe_studio.library import Library

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    PKG,
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    frame_pauses,
    imports,
    settle,
)


def _fill(side: Side, seeds: list[int]) -> None:
    for seed in seeds:
        side.frame.add(pattern(seed), title=f"t{seed}")


@pytest.mark.parametrize("newer", ["frame_sync_aa0000000001", "frame_sync_downloads"])
async def test_a_store_from_a_newer_major_is_never_written_over(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    hass_storage: dict[str, Any],
    newer: str,
) -> None:
    key = f"artframe_studio.{newer}"
    hass_storage[key] = {"version": 2, "minor_version": 1, "key": key, "data": {"count": 7}}
    side = Side(hass, aioclient_mock, library)
    for _ in range(2):
        # A failed read is not "loaded": the second try fails the same way, empty and silent.
        with pytest.raises(UnsupportedStorageVersionError):
            await side.sync.async_load()
    await side.pacer.async_flush()
    assert hass_storage[key]["data"] == {"count": 7}


@pytest.mark.usefixtures("pauses")
async def test_a_stopped_pass_leaves_the_library_to_the_next_setup(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, tmp_path: Path
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [90, 91])
    await side.coordinator.async_refresh()
    reached, release = asyncio.Event(), asyncio.Event()

    async def blocked(hass: HomeAssistant, url: str) -> bytes:
        reached.set()
        await release.wait()
        return await fetch_bytes(hass, url)

    with patch(f"{PKG}.frame_sync.fetch_bytes", blocked):
        await side.sync.async_start()
        await reached.wait()
        await side.sync.async_stop()
        # The next setup builds its own library from the same folder and renames an album.
        fresh = Library(hass, tmp_path / "library")
        await fresh.load()
        await fresh.create_album("Holiday")
        release.set()
        await settle(hass)
    assert await imports(library) == []
    again = Library(hass, tmp_path / "library")
    await again.load()
    assert [a.name for a in await again.albums()] == ["Holiday"]
    # Stopped for good: a change on the frame starts no new work and no retry timer.
    side.sync._changed()
    side.sync._fail()
    assert side.sync._retry_unsub is None
    await side.sync.async_stop()


@pytest.mark.usefixtures("pauses")
async def test_stop_waits_for_the_picture_it_is_storing(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [92])
    await side.coordinator.async_refresh()
    reached, release = asyncio.Event(), asyncio.Event()

    async def slow_landing(*args: Any, **kwargs: Any) -> str:
        reached.set()
        await release.wait()
        return await land_picture(*args, **kwargs)

    with patch(f"{PKG}.frame_sync.land_picture", slow_landing):
        await side.sync.async_start()
        await reached.wait()
        stopping = asyncio.create_task(side.sync.async_stop())
        for _ in range(5):
            await asyncio.sleep(0)
        assert not stopping.done(), "a write that began must finish before the stop returns"
        release.set()
        await stopping
    assert len(await imports(library)) == 1
