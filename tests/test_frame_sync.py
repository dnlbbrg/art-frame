"""Tests for copying every frame's pictures into the library (frame_sync.py).

Synthetic block pictures only; no network beyond the mocked presigned URLs.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import re
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiBudgetError
from custom_components.artframe_studio.const import (
    FRAME_IMPORT_SOURCE,
    FRAME_SYNC_PAUSE_SECONDS,
    FRAME_SYNC_RETRY_SECONDS,
    PRIORITY_MANUAL,
)
from custom_components.artframe_studio.coordinator import fetch_bytes
from custom_components.artframe_studio.delivery import DeliveryQueue
from custom_components.artframe_studio.frame_sync_pacer import SyncPacer
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import DeliveryPhase, LibraryImage

from .fakes import HOST, FakeOpenApi, cloud_copy, pattern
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

# ------------------------------------------------------------------ path 1


async def test_current_picture_becomes_protected_frame_import(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    key = side.frame.show(pattern(1))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    rows = await imports(library)
    assert len(rows) == 1
    image = rows[0]
    assert image.protected
    assert image.source == FRAME_IMPORT_SOURCE
    assert [(o.device_id, o.album_id, o.object_key) for o in image.origins] == [
        (side.info.device_id, None, key)
    ]
    assert side.sync.image_for_key(key) == image.id


async def test_status_counts_only_pictures_outside_the_trash(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    side.frame.show(pattern(1))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    (image,) = await imports(library)
    assert side.sync.status().imported == 1
    await library.trash(image.id, force=True)
    assert side.sync.status().imported == 0
    await library.restore(image.id)
    assert side.sync.status().imported == 1


async def test_current_picture_import_makes_no_api_call(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    side = Side(hass, aioclient_mock, library)
    side.frame.show(pattern(2))
    await side.coordinator.async_refresh()
    before = (side.calls(), aioclient_mock.call_count)
    await side.sync.import_current()
    assert (side.calls(), aioclient_mock.call_count) == before
    assert downloads == []
    assert len(await imports(library)) == 1


async def test_current_picture_is_stored_upright_for_the_mounting(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    # A landscape frame keeps its picture in the portrait buffer: 600x800 raw.
    side = Side(hass, aioclient_mock, library, mounting=270, app=False)
    side.frame.show(pattern(3, (600, 800)))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    (image,) = await imports(library)
    assert (image.width, image.height) == (800, 600)


@pytest.fixture
def fast_delivery(freezer: FrozenDateTimeFactory) -> Any:
    async def sleep(seconds: float) -> None:
        freezer.tick(timedelta(seconds=seconds))

    with patch(f"{PKG}.delivery_confirm._sleep", sleep):
        yield


async def _delivered(side: Side, seed: int) -> tuple[DeliveryQueue, LibraryImage]:
    """Deliver one of our own pictures to the frame and return the queue and image."""
    queue = DeliveryQueue(
        side.hass,
        None,
        side.info,
        side.coordinator,
        side.openapi,  # type: ignore[arg-type]
        None,
        side.library,
        side.sync,
    )
    image = await side.library.add(pattern(seed), title="mine", source="upload")
    delivery = await queue.submit(image.id, priority=PRIORITY_MANUAL, source="test")
    await settle(side.hass)
    assert next(d for d in queue.history() if d.id == delivery.id).phase is DeliveryPhase.SHOWN
    return queue, image


@pytest.mark.usefixtures("fast_delivery")
async def test_current_picture_of_own_delivery_links_existing_image(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _queue, mine = await _delivered(side, 4)
    await side.sync.import_current()
    rows, _ = await library.list(None, 1000)
    assert [i.id for i in rows] == [mine.id]
    linked = await library.get(mine.id)
    assert linked.source == "upload"
    assert [o.device_id for o in linked.origins] == [side.info.device_id]


@pytest.mark.usefixtures("fast_delivery")
@pytest.mark.parametrize("mounting", [90, 180, 270])
async def test_turned_frame_copy_of_a_delivery_links_without_a_library_twin(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, mounting: int
) -> None:
    """The link is found by the delivery (compared upright), not by a look-alike in the library."""
    side = Side(hass, aioclient_mock, library, mounting=mounting, app=False)
    _queue, mine = await _delivered(side, 4)
    with patch(f"{PKG}.frame_sync_copy.library_twin", return_value=None):
        await side.coordinator.async_refresh()
        await side.sync.import_current()
    assert await imports(library) == []
    assert [(o.device_id, o.mounting) for o in (await library.get(mine.id)).origins] == [
        (side.info.device_id, mounting)
    ]


@pytest.mark.usefixtures("fast_delivery")
async def test_turned_frame_copy_of_another_picture_is_not_linked_to_a_delivery(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=90, app=False)
    _queue, mine = await _delivered(side, 4)
    side.frame.show(cloud_copy(pattern(9, (800, 600)), 90))
    await side.coordinator.async_refresh()
    with patch(f"{PKG}.frame_sync_copy.library_twin", return_value=None):
        await side.sync.import_current()
    (copy,) = await imports(library)
    assert copy.id != mine.id
    assert (await library.get(mine.id)).origins == []


def test_side_uploads_come_back_turned_by_its_mounting(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    assert Side(hass, aioclient_mock, library, mounting=270).frame.cloud_mounting == 270


@pytest.mark.usefixtures("fast_delivery")
async def test_delivered_picture_stays_out_of_the_frame_imports(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    _queue, mine = await _delivered(side, 5)
    await side.sync.import_current()
    assert await imports(library) == await imports(library, side.info.device_id) == []
    assert library.count(view="imports", frame="AA0000000001") == side.sync.status().imported == 0
    assert [o.device_id for o in (await library.get(mine.id)).origins] == [side.info.device_id]


@pytest.mark.usefixtures("fast_delivery", "pauses")
async def test_backup_before_delete_keeps_protected_copy_of_own_delivery(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    _queue, mine = await _delivered(side, 7)
    await side.coordinator.async_refresh()
    album = side.coordinator.album
    assert album is not None and len(album) == 1
    await side.sync.album_pass(album)
    # The background pass links the delivery: the user's own image, still trashable.
    assert side.sync.has_entry(album[0].album_id)
    assert not side.sync.has_entry(album[0].album_id, protected=True)
    await side.sync.import_entries(album, strict=True)
    assert side.sync.has_entry(album[0].album_id, protected=True)
    copies = [i for i in await imports(library) if i.source == FRAME_IMPORT_SOURCE]
    assert len(copies) == 1 and copies[0].protected
    assert not (await library.get(mine.id)).protected


async def test_same_picture_on_two_frames_is_one_image_with_two_origins(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    one = Side(hass, aioclient_mock, library, "AA0000000001", app=False)
    two = Side(hass, aioclient_mock, library, "AA0000000002", app=False)
    one.frame.show(pattern(6))
    two.frame.next_id = 50  # distinct object keys on the second fake cloud
    two.frame.show(pattern(6))
    for side in (one, two):
        await side.coordinator.async_refresh()
        await side.sync.import_current()
    (image,) = await imports(library)
    assert sorted(o.device_id for o in image.origins) == ["AA0000000001", "AA0000000002"]
    assert len(await imports(library, "AA0000000002")) == 1


# ------------------------------------------------------------------ path 2


def _fill(side: Side, seeds: list[int]) -> None:
    for seed in seeds:
        side.frame.add(pattern(seed), title=f"t{seed}")


@pytest.mark.usefixtures("pauses")
async def test_album_sync_imports_every_entry_once(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [10, 11, 12])
    await side.coordinator.async_refresh()
    assert side.coordinator.album is not None
    await side.sync.import_current()
    await side.sync.album_pass(side.coordinator.album)
    await side.sync.album_pass(side.coordinator.album)
    assert len(downloads) == 3
    rows = await imports(library)
    assert len(rows) == 3
    assert all(i.protected for i in rows)
    assert sorted(i.title or "" for i in rows) == ["t10", "t11", "t12"]
    assert side.sync.status().state == "done"


@pytest.mark.usefixtures("pauses")
async def test_library_copy_names_the_copy_and_its_trash(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    """Trashing the copy leaves the picture on the frame: the album entry says so."""
    side = Side(hass, aioclient_mock, library)
    _fill(side, [20, 21])
    await side.coordinator.async_refresh()
    album = side.coordinator.album
    assert album is not None
    await side.sync.import_current()
    await side.sync.album_pass(album)
    first, second = album
    copy = side.sync.library_copy(first.album_id)
    assert copy is not None
    image_id, in_trash = copy
    assert not in_trash
    assert (await library.get(image_id)).title == first.title
    await library.trash(image_id, force=True)
    assert side.sync.library_copy(first.album_id) == (image_id, True)
    second_copy = side.sync.library_copy(second.album_id)
    assert second_copy is not None and second_copy[1] is False
    assert side.sync.library_copy(999999) is None


@pytest.mark.usefixtures("pauses")
async def test_album_entry_with_current_key_links_current_copy(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    side = Side(hass, aioclient_mock, library)
    side.frame.show(pattern(13))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    assert side.coordinator.album is not None
    await side.sync.album_pass(side.coordinator.album)
    assert downloads == []
    (image,) = await imports(library)
    assert [o.album_id for o in image.origins] == [side.coordinator.album[0].album_id]
    assert side.sync.has_entry(side.coordinator.album[0].album_id)


@pytest.mark.usefixtures("pauses")
async def test_album_sync_resumes_after_restart(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [20, 21, 22, 23])
    await side.coordinator.async_refresh()
    album = side.coordinator.album
    assert album is not None

    async def crash_on_third(hass_: HomeAssistant, url: str) -> bytes:
        downloads.append(url)
        if len(downloads) == 3:
            raise asyncio.CancelledError
        return await fetch_bytes(hass_, url)

    with (
        patch(f"{PKG}.frame_sync.fetch_bytes", crash_on_third),
        pytest.raises(asyncio.CancelledError),
    ):
        await side.sync.album_pass(album)
    assert len(await imports(library)) == 2

    downloads.clear()
    restarted = side.new_sync()
    await restarted.async_load()
    await restarted.album_pass(album)
    assert len(downloads) == 2
    assert len(await imports(library)) == 4


async def test_album_sync_downloads_one_at_a_time_with_pause(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    pauses: list[float],
) -> None:
    pacer = SyncPacer(hass)
    one = Side(hass, aioclient_mock, library, "AA0000000001", pacer=pacer)
    two = Side(hass, aioclient_mock, library, "AA0000000002", pacer=pacer)
    two.frame.next_id = 50
    _fill(one, [30, 31])
    _fill(two, [32, 33])
    running = 0
    most = 0

    async def fetch(hass_: HomeAssistant, url: str) -> bytes:
        nonlocal running, most
        running += 1
        most = max(most, running)
        await asyncio.sleep(0)
        running -= 1
        return await fetch_bytes(hass_, url)

    for side in (one, two):
        await side.coordinator.async_refresh()
    with patch(f"{PKG}.frame_sync.fetch_bytes", fetch):
        await asyncio.gather(
            one.sync.album_pass(one.coordinator.album or []),
            two.sync.album_pass(two.coordinator.album or []),
        )
    assert most == 1
    assert pauses == [FRAME_SYNC_PAUSE_SECONDS] * 4
    assert len(await imports(library)) == 4


@pytest.mark.usefixtures("pauses")
async def test_album_sync_stops_at_daily_download_cap(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, downloads: list[str]
) -> None:
    side = Side(hass, aioclient_mock, library, pacer=SyncPacer(hass, cap=2))
    _fill(side, [40, 41, 42, 43])
    await side.coordinator.async_refresh()
    await side.sync.album_pass(side.coordinator.album or [])
    assert len(downloads) == 2
    status = side.sync.status()
    assert status.state == "budget"
    assert status.retry_at == dt_util.start_of_local_day() + timedelta(days=1)


async def test_budget_exhausted_sets_budget_state(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    side.frame.show(pattern(44))
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    assert side.sync.status().state == "current_only"

    async def refused(device_id: str, kind: str = "status") -> Any:
        raise ApiBudgetError("share used up")

    with patch.object(side.openapi, "status", refused):
        await side.coordinator.async_refresh()
    assert side.sync.status().state == "budget"


async def test_failed_download_sets_failed_and_retries_later(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
    pauses: list[float],
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [50])
    await side.coordinator.async_refresh()
    aioclient_mock.clear_requests()
    aioclient_mock.get(re.compile(rf"{re.escape(HOST)}/.*"), status=404)
    await side.sync.import_current()
    await side.sync.album_pass(side.coordinator.album or [])
    status = side.sync.status()
    assert (status.state, status.failed) == ("failed", 1)
    assert status.retry_at == dt_util.utcnow() + timedelta(seconds=FRAME_SYNC_RETRY_SECONDS)
    assert await imports(library) == []

    aioclient_mock.clear_requests()
    aioclient_mock.get(f"{HOST}/obj1.jpg", content=pattern(50))
    freezer.tick(timedelta(seconds=FRAME_SYNC_RETRY_SECONDS))
    async_fire_time_changed(hass)
    await settle(hass)
    assert side.sync.status().state == "done"
    assert len(await imports(library)) == 1


# ---------------------------------------------------------------- removed


async def _passes(side: Side, freezer: FrozenDateTimeFactory, listings: list[bool]) -> LibraryImage:
    """Run album passes where True lists the one entry and False leaves it out."""
    entries = side.coordinator.album or []
    for listed in listings:
        await side.sync.album_pass(entries if listed else [])
        freezer.tick(timedelta(minutes=15))
    (image,) = await imports(side.library)
    return image


@pytest.mark.usefixtures("pauses")
async def test_entry_missing_once_marks_nothing(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [60])
    await side.coordinator.async_refresh()
    image = await _passes(side, freezer, [True, False])
    assert image.origins[0].removed_at is None


@pytest.mark.usefixtures("pauses")
async def test_entry_missing_twice_marks_origin_removed_and_keeps_copy(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [61])
    await side.coordinator.async_refresh()
    image = await _passes(side, freezer, [True, False, False])
    assert image.origins[0].removed_at is not None
    assert image.trashed_at is None
    assert image.protected
    assert side.sync.status().removed == 1
    assert side.frame.delete_calls == 0


@pytest.mark.usefixtures("pauses")
async def test_returning_entry_clears_removed(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [62])
    await side.coordinator.async_refresh()
    image = await _passes(side, freezer, [True, False, False, True])
    assert image.origins[0].removed_at is None
    assert side.sync.status().removed == 0


# ------------------------------------------------------------------ safety


@pytest.mark.usefixtures("pauses")
async def test_sync_never_sends_frame_commands(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library)
    side.frame.show(pattern(70))
    _fill(side, [71, 72])
    await side.coordinator.async_refresh()
    stop = await side.sync.async_start()
    await settle(hass)
    await side.sync.retry()
    await side.sync.import_entries(side.coordinator.album or [], strict=True)
    stop()
    assert (side.frame.upload_calls, side.frame.delete_calls) == (0, 0)
    assert not any(isinstance(v, FakeOpenApi) for v in vars(side.sync).values())
    assert len(await imports(library)) == 3


async def test_without_app_state_is_current_only(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False)
    assert side.sync.status().state == "waiting"
    side.frame.show(pattern(80))
    await side.coordinator.async_refresh()
    stop = await side.sync.async_start()
    await settle(hass)
    stop()
    assert side.sync.status().state == "current_only"
    assert side.sync.status().imported == 1


async def test_signed_out_app_state_is_signed_out(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, app=False, signed_out=True)
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    assert side.sync.status().state == "signed_out"


async def test_imported_map_taken_over_from_delivery_store(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    hass_storage: dict[str, Any],
    downloads: list[str],
) -> None:
    side = Side(hass, aioclient_mock, library)
    _fill(side, [90])
    old = await library.add(pattern(90), title="old", source=FRAME_IMPORT_SOURCE, protected=True)
    hass_storage["artframe_studio.deliveries_aa0000000001"] = {
        "version": 1,
        "key": "artframe_studio.deliveries_aa0000000001",
        "data": {"deliveries": [], "imported": {"1": old.id}},
    }
    await side.coordinator.async_refresh()
    queue = DeliveryQueue(
        hass,
        None,
        side.info,
        side.coordinator,
        side.openapi,  # type: ignore[arg-type]
        None,
        library,
        side.sync,
    )
    await queue.resume_after_restart()
    assert side.sync.has_entry(1)
    await side.sync.import_entries(side.coordinator.album or [], strict=True)
    assert downloads == []
    await settle(hass)
    saved = hass_storage["artframe_studio.frame_sync_aa0000000001"]["data"]
    assert saved["entries"]["1"]["image_id"] == old.id
    assert "imported" not in hass_storage["artframe_studio.deliveries_aa0000000001"]["data"]


async def test_pacer_flush_writes_the_tally_now(
    hass: HomeAssistant, hass_storage: dict[str, Any]
) -> None:
    from custom_components.artframe_studio.frame_sync_pacer import SyncPacer  # noqa: PLC0415

    pacer = SyncPacer(hass)
    await pacer.async_load()
    pacer.count()
    pacer.count()
    assert "artframe_studio.frame_sync_downloads" not in hass_storage
    await pacer.async_flush()
    assert hass_storage["artframe_studio.frame_sync_downloads"]["data"]["count"] == 2
