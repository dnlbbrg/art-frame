"""A retry of a failed sync pass copies again without counting the cached listing anew."""

from __future__ import annotations

from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.library import Library

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    frame_pauses,
    imports,
)


@pytest.mark.usefixtures("pauses")
async def test_a_retry_does_not_count_an_old_listing_again(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
) -> None:
    """A retry works on the cached listing: it is no second listing without the entry."""
    side = Side(hass, aioclient_mock, library)
    for seed in (64, 65):
        side.frame.add(pattern(seed))
    await side.coordinator.async_refresh()
    await side.sync.album_pass(side.coordinator.album or [])
    side.frame.album.pop()
    await side.coordinator.async_refresh()
    await side.sync.album_pass(side.coordinator.album or [])
    listed_at = side.sync.map.listed_at
    freezer.tick(timedelta(minutes=20))
    await side.sync.retry()
    assert side.sync.map.listed_at == listed_at
    assert all(i.origins[0].removed_at is None for i in await imports(library))
