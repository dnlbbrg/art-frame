"""One upload leaves one origin per frame: the album entry and the reported picture are one."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import json
from pathlib import Path

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import FrameOrigin

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    imports,
)

FRAME = "AA0000000001"
EARLY = datetime(2026, 12, 15, 15, 56, 22, tzinfo=UTC)
LATE = EARLY + timedelta(seconds=12)


def _album(album_id: int = 100001, at: datetime = EARLY) -> FrameOrigin:
    return FrameOrigin(FRAME, album_id, "ab12cd34.jpg", at, mounting=0)


def _reported(at: datetime = LATE) -> FrameOrigin:
    return FrameOrigin(FRAME, None, "ab12cd34.jpg", at, mounting=0)


@pytest.fixture
async def lib(hass: HomeAssistant, tmp_path: Path) -> Library:
    library = Library(hass, tmp_path / "library")
    await library.load()
    return library


async def test_the_reported_picture_after_the_album_entry_adds_no_origin(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    key = side.frame.show(pattern(5))
    await side.coordinator.async_refresh()
    await side.sync.album_pass(await side.app.list_album(side.info.device_id))  # type: ignore[union-attr]
    await side.sync.import_current()
    (image,) = await imports(library)
    assert [(o.album_id, o.object_key) for o in image.origins] == [(side.frame.album[0]["id"], key)]


async def test_the_album_entry_after_the_reported_picture_fills_in_the_album_id(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    key = side.frame.show(pattern(6))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    await side.sync.album_pass(await side.app.list_album(side.info.device_id))  # type: ignore[union-attr]
    (image,) = await imports(library)
    assert [(o.album_id, o.object_key) for o in image.origins] == [(side.frame.album[0]["id"], key)]


async def test_filling_in_the_album_id_keeps_the_earliest_time(lib: Library) -> None:
    image = await lib.add(pattern(7), title=None, source="upload", origin=_reported(EARLY))
    after = await lib.add_origin(image.id, _album(at=LATE))
    assert [(o.album_id, o.added_at) for o in after.origins] == [(100001, EARLY)]


async def test_a_stored_sidecar_with_the_duplicate_pair_loads_as_one(
    hass: HomeAssistant, lib: Library, tmp_path: Path
) -> None:
    image = await lib.add(pattern(9), title=None, source="upload")
    path = lib._dir(image.id) / "meta.json"
    raw = json.loads(path.read_text())
    # What the owner's install holds: the reported picture twelve seconds after the album entry.
    raw["origins"] = [_reported().to_dict(), _album().to_dict()]
    path.write_text(json.dumps(raw))
    fresh = Library(hass, tmp_path / "library")
    await fresh.load()
    (origin,) = fresh.image(image.id).origins
    assert (origin.album_id, origin.object_key, origin.added_at) == (100001, "ab12cd34.jpg", EARLY)
    # repaired on disk, not only in memory
    assert len(json.loads(path.read_text())["origins"]) == 1
