"""Shared rig of the tests that take pictures off a frame: a fake frame, real sync and library."""

from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.coordinator import ALBUM_REFRESH_SECONDS
from custom_components.artframe_studio.frame_delete import Removed
from custom_components.artframe_studio.frame_delete_chosen import Pick, async_delete_chosen
from custom_components.artframe_studio.frame_sweep import async_sweep
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import AlbumEntry

from .fakes import FakeApp, frame_info, pattern
from .frame_sync_support import Side


class Removal(Side):
    """One frame with a sync, a library and the runtime a chosen delete reads."""

    app: FakeApp

    def __init__(
        self, hass: HomeAssistant, mock: AiohttpClientMocker, library: Library, generation: int
    ) -> None:
        super().__init__(hass, mock, library)
        self.frame.generation = generation
        self.info = frame_info(generation=generation)
        self.coordinator.frame = self.info
        self.runtime: Any = SimpleNamespace(
            app=self.app, syncs={self.id: self.sync}, frames={self.id: self.info}
        )

    @property
    def id(self) -> str:
        return self.info.device_id

    @property
    def map(self) -> Any:
        return self.sync.map

    def fill(self, count: int) -> None:
        """Put pictures in the album, the newest on display. Their album ids are 1 to count."""
        for _ in range(count):
            self.frame.show(pattern(200 + self.frame.next_id, (90, 120)))

    def index(self, album_id: int) -> int:
        return next(e["index"] for e in self.frame.album if e["id"] == album_id)

    def item(self, album_id: int) -> dict[str, Any]:
        return next(e for e in self.frame.album if e["id"] == album_id)

    def ids(self) -> list[int]:
        return sorted(e["id"] for e in self.frame.album)

    async def album(self) -> list[AlbumEntry]:
        return await self.app.list_album(self.id)

    async def know(self) -> None:
        """Let the sync copy the whole album, as it does in the background."""
        await self.sync.async_load()
        album = await self.album()
        self.map.see_album(album)
        await self.sync.import_entries(album, strict=True)

    async def reload(self) -> None:
        """Restart: a new sync reads the map from storage."""
        self.sync = self.runtime.syncs[self.id] = self.new_sync()
        await self.sync.async_load()

    async def delete(self, **pick: Any) -> Removed:
        return await async_delete_chosen(self.runtime, self.id, Pick(**pick))

    async def refused(self, **pick: Any) -> str | None:
        """Try a delete that must be refused with nothing sent. Returns the reason."""
        before = (list(self.frame.released), list(self.frame.forgotten), self.ids())
        with pytest.raises(ServiceValidationError) as err:
            await self.delete(**pick)
        assert (self.frame.released, self.frame.forgotten, self.ids()) == before
        return err.value.translation_key

    async def online(self, value: bool) -> None:
        """Let the coordinator report the frame online or offline."""
        self.frame.online = value
        await self.coordinator.async_refresh()

    def damage(self, album_id: int) -> None:
        """Damage the library file that backs an album entry up."""
        image_id = self.map.protected_copy(album_id)
        path = self.library._original_path(image_id)
        path.write_bytes(path.read_bytes()[:-20] + b"0" * 20)


@pytest.fixture(name="gen1")
def removal_gen1(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> Removal:
    return Removal(hass, aioclient_mock, library, 1)


@pytest.fixture(name="gen2")
def removal_gen2(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> Removal:
    return Removal(hass, aioclient_mock, library, 2)


@pytest.fixture(name="rig", params=[1, 2], ids=["gen1", "gen2"])
def removal_rig(
    request: pytest.FixtureRequest,
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
) -> Removal:
    return Removal(hass, aioclient_mock, library, request.param)


async def sweep(rig: Removal, listed: Any = None) -> None:
    """Run one sweep now, as if the last one and the last reading were long ago."""
    rig.map.swept_at = rig.map.storage_at = None
    album = await rig.album() if listed is None else listed
    await async_sweep(rig.app, rig.sync, rig.info, album)


async def leave_behind(rig: Removal, freezer: FrozenDateTimeFactory, *album_ids: int) -> list[int]:
    """Let the album lose pictures the frame keeps, and let enough listings notice it."""
    await rig.know()
    indexes = [rig.index(a) for a in album_ids]
    for album_id in album_ids:
        rig.frame.album.remove(rig.item(album_id))
    rig.frame.stranded.update(indexes)
    await listings_pass(rig, freezer)
    return indexes


async def listings_pass(rig: Removal, freezer: FrozenDateTimeFactory) -> None:
    for _ in range(2):
        await rig.map.mark_missing(await rig.album())
        freezer.tick(timedelta(seconds=ALBUM_REFRESH_SECONDS))
