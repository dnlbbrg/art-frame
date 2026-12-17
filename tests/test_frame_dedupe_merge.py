"""The start merge of frame copies goes through the library's one merge path."""

from __future__ import annotations

import io
from typing import Any

from homeassistant.core import HomeAssistant
from PIL import Image
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.frame_dedupe import merge_frame_copies
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import LibraryImage

from .fakes import pattern
from .frame_sync_support import Side, frame_library, merge_runtime  # noqa: F401


async def _copy(library: Library, seed: int, quality: int = 90) -> LibraryImage:
    """Add a frame copy of one picture; another quality makes other bytes of the same look."""
    out = io.BytesIO()
    Image.open(io.BytesIO(pattern(seed))).save(out, "JPEG", quality=quality)
    return await library.add(out.getvalue(), title=None, source=FRAME_IMPORT_SOURCE, protected=True)


async def _merge(hass: HomeAssistant, *sides: Side) -> int:
    return await merge_frame_copies(hass, merge_runtime(sides[0].library, *sides))


async def test_start_merge_goes_through_merge_pictures(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    album = await library.create_album("Urlaub")
    keeper = await _copy(library, 31, 90)
    twin = await _copy(library, 31, 70)
    await library.set_image_albums(twin.id, [album.id])
    await library.set_album_cover(album.id, twin.id)
    assert await _merge(hass, side) == 1
    after = await library.get(keeper.id)
    assert twin.sha256 in after.received_sha256 and after.albums == [album.id]
    assert (await library.albums())[0].cover_image_id == keeper.id
    gone = await library.get(twin.id)
    assert gone.merged_into == keeper.id and gone.trashed_at and gone.protected
    assert library.backup_of(keeper.id) == twin.id and library.pending_merges() == {}


async def test_restored_merged_copy_is_not_merged_again_by_the_start_merge(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    keeper = await _copy(library, 32, 90)
    twin = await _copy(library, 32, 70)
    assert await _merge(hass, side) == 1
    await library.restore(twin.id)
    assert await _merge(hass, side) == 0
    assert (await library.get(twin.id)).trashed_at is None
    assert (await library.get(keeper.id)).trashed_at is None


async def test_kept_apart_lookalike_copies_stay_apart(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    hass_storage: dict[str, Any],
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    one = await _copy(library, 33, 90)
    two = await _copy(library, 33, 70)
    await library.keep_apart(one.id, two.id)
    assert await _merge(hass, side) == 0
    assert library.count(view="trash") == 0
    # A pair kept apart is decided, not pending: the run counts as done.
    assert hass_storage["artframe_studio.frame_dedupe"]["data"] == {"merged_v2": True}


async def test_held_copy_sets_retry(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    hass_storage: dict[str, Any],
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    keeper = await _copy(library, 34, 90)
    twin = await _copy(library, 34, 70)
    library.pin(twin.id, "delivery")
    runtime = merge_runtime(library, side)
    assert await merge_frame_copies(hass, runtime) == 0
    assert "artframe_studio.frame_dedupe" not in hass_storage
    library.unpin(twin.id, "delivery")
    assert await merge_frame_copies(hass, runtime) == 1
    assert (await library.get(twin.id)).merged_into == keeper.id
