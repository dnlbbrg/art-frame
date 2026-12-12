"""Tests for the actions: happy path and validation error for each."""

from __future__ import annotations

from dataclasses import replace
import io
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError, Unauthorized
from homeassistant.helpers import area_registry as ar, device_registry as dr
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from PIL import Image
import probatio
import pytest
from pytest_homeassistant.common import MockUser

from custom_components.artframe_studio import frame_sync as real_frame_sync
from custom_components.artframe_studio.api.errors import ApiBudgetError
from custom_components.artframe_studio.const import (
    DOMAIN,
    PRIORITY_AUTOMATION,
    PRIORITY_MANUAL,
)
from custom_components.artframe_studio.models import AlbumEntry, Capability, Support
from custom_components.artframe_studio.runtime import SIGNAL_CHANGED
from tests.module_fakes import Spy
from tests.services_support import (
    GEN1,
    GEN2,
    _call,
    _device,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    platforms,
    png,
    spy,
)

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "platforms", "spy"]


async def test_show_image_by_library_id(hass: HomeAssistant, entry, spy: Spy) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    result = await _call(
        hass,
        "show_image",
        {"device_id": _device(hass, GEN2), "image_id": image.id, "fit": "contain"},
    )
    submitted = spy.queues[GEN2].submitted
    assert submitted == [
        {
            "image_id": image.id,
            "fit": "contain",
            "priority": PRIORITY_AUTOMATION,
            "source": "service",
        }
    ]
    assert [d["device_id"] for d in result["deliveries"]] == [GEN2]
    assert result["deliveries"][0]["phase"] == "queued"
    assert spy.queues[GEN1].submitted == []


async def test_show_image_by_user_is_manual_priority(
    hass: HomeAssistant, entry, spy: Spy, hass_admin_user: MockUser
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    await _call(
        hass,
        "show_image",
        {"device_id": _device(hass, GEN2), "image_id": image.id},
        context=Context(user_id=hass_admin_user.id),
    )
    assert spy.queues[GEN2].submitted[0]["priority"] == PRIORITY_MANUAL


@pytest.mark.parametrize("name", ["show_image", "show_temporarily"])
async def test_non_admin_cannot_make_home_assistant_fetch_a_url(
    hass: HomeAssistant, entry, spy: Spy, hass_read_only_user: MockUser, name: str
) -> None:
    data = {"device_id": _device(hass, GEN2), "url": "https://example.com/a.png"}
    if name == "show_temporarily":
        data["duration"] = "00:01:00"
    with (
        patch(
            "custom_components.artframe_studio.services.async_fetch_image", new=AsyncMock()
        ) as fetch,
        pytest.raises(Unauthorized),
    ):
        await _call(hass, name, data, context=Context(user_id=hass_read_only_user.id))
    fetch.assert_not_awaited()
    assert spy.queues[GEN2].submitted == []


async def test_non_admin_cannot_use_a_media_source(
    hass: HomeAssistant, entry, hass_read_only_user: MockUser
) -> None:
    with pytest.raises(Unauthorized):
        await _call(
            hass,
            "show_image",
            {"device_id": _device(hass, GEN2), "media_content_id": "media-source://x/y.png"},
            context=Context(user_id=hass_read_only_user.id),
        )


async def test_non_admin_may_show_a_library_image(
    hass: HomeAssistant, entry, spy: Spy, hass_read_only_user: MockUser
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    await _call(
        hass,
        "show_image",
        {"device_id": _device(hass, GEN2), "image_id": image.id},
        context=Context(user_id=hass_read_only_user.id),
    )
    assert spy.queues[GEN2].submitted[0]["priority"] == PRIORITY_MANUAL


async def test_admin_may_show_a_url(
    hass: HomeAssistant, entry, spy: Spy, hass_admin_user: MockUser
) -> None:
    with patch(
        "custom_components.artframe_studio.services.async_fetch_image",
        new=AsyncMock(return_value=png()),
    ):
        await _call(
            hass,
            "show_image",
            {"device_id": _device(hass, GEN2), "url": "https://example.com/a.png"},
            context=Context(user_id=hass_admin_user.id),
        )
    assert len(spy.queues[GEN2].submitted) == 1


async def test_show_image_by_area_and_entity_and_place(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    area = ar.async_get(hass).async_create("Living room")
    dr.async_get(hass).async_update_device(_device(hass, GEN2), area_id=area.id)
    dr.async_get(hass).async_update_device(_device(hass, GEN1), area_id=area.id)
    result = await _call(hass, "show_image", {"area_id": area.id, "image_id": image.id})
    assert {d["device_id"] for d in result["deliveries"]} == {GEN1, GEN2}

    place = (await entry.runtime_data.places.list())[0]
    for queue in spy.queues.values():
        queue.submitted.clear()
    result = await _call(hass, "show_image", {"place_id": place.id, "image_id": image.id})
    assert len(result["deliveries"]) == 4


async def test_show_image_from_media_source(hass: HomeAssistant, entry, spy: Spy) -> None:
    with patch(
        "custom_components.artframe_studio.services.async_fetch_image",
        new=AsyncMock(return_value=png((1, 2, 3))),
    ) as fetch:
        await _call(
            hass,
            "show_image",
            {"device_id": _device(hass, GEN2), "media_content_id": "media-source://x/y.png"},
        )
    assert fetch.await_args.kwargs == {"media_content_id": "media-source://x/y.png", "url": None}
    assert len(spy.queues[GEN2].submitted) == 1
    page, _ = await entry.runtime_data.library.list(None)
    assert [i.source for i in page] == ["service"]


@pytest.mark.parametrize(
    ("data", "match"),
    [
        ({}, "exactly one"),
        ({"image_id": "a", "url": "https://example.com/a.png"}, "exactly one|more than one"),
        ({"image_id": "a", "fit": "stretch"}, "fit"),
    ],
)
async def test_show_image_schema_errors(hass: HomeAssistant, entry, data: dict, match: str) -> None:
    with pytest.raises(probatio.Invalid, match=match):
        await _call(hass, "show_image", {"device_id": _device(hass, GEN2), **data})


async def test_show_image_unknown_image(hass: HomeAssistant, entry) -> None:
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "show_image", {"device_id": _device(hass, GEN2), "image_id": "missing"})
    assert err.value.translation_key == "image_not_found"


async def test_show_image_without_target_is_refused(hass: HomeAssistant, entry) -> None:
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "show_image", {"image_id": "x"})
    assert err.value.translation_key == "no_target"


async def test_unsupported_upload_is_refused(hass: HomeAssistant, entry, spy: Spy) -> None:
    runtime = entry.runtime_data
    frame = runtime.frames[GEN2]
    caps = {**frame.capabilities, Capability.UPLOAD: Support.UNSUPPORTED}
    runtime.frames[GEN2] = replace(frame, capabilities=caps)
    image = await runtime.library.add(png(), title="t", source="upload")
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "show_image", {"device_id": _device(hass, GEN2), "image_id": image.id})
    assert err.value.translation_key == "unsupported_for_frame"
    assert spy.queues[GEN2].submitted == []


async def test_bad_image_bytes_are_a_validation_error(hass: HomeAssistant, entry) -> None:
    with (
        patch(
            "custom_components.artframe_studio.services.async_fetch_image",
            new=AsyncMock(return_value=b"not an image"),
        ),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass,
            "show_image",
            {"device_id": _device(hass, GEN2), "url": "https://example.com/x.png"},
        )
    assert err.value.translation_key == "invalid_image"


async def test_show_random_picks_from_album(hass: HomeAssistant, entry, spy: Spy) -> None:
    library = entry.runtime_data.library
    album = await library.create_album("Summer")
    a = await library.add(png((1, 1, 1)), title="a", source="upload", albums=[album.id])
    b = await library.add(png((9, 9, 9)), title="b", source="upload", albums=[album.id])
    result = await _call(
        hass, "show_random", {"device_id": _device(hass, GEN2), "album_id": album.id}
    )
    picked = spy.queues[GEN2].submitted[0]["image_id"]
    assert picked in {a.id, b.id}
    assert len(result["deliveries"]) == 1


async def test_show_random_empty_or_unknown_album(hass: HomeAssistant, entry) -> None:
    album = await entry.runtime_data.library.create_album("Empty")
    for album_id, key in ((album.id, "album_empty"), ("nope", "album_not_found")):
        with pytest.raises(ServiceValidationError) as err:
            await _call(
                hass, "show_random", {"device_id": _device(hass, GEN2), "album_id": album_id}
            )
        assert err.value.translation_key == key


async def test_show_temporarily_passes_duration(hass: HomeAssistant, entry, spy: Spy) -> None:
    image = await entry.runtime_data.library.add(png(), title="t", source="upload")
    await _call(
        hass,
        "show_temporarily",
        {
            "device_id": _device(hass, GEN2),
            "image_id": image.id,
            "duration": {"minutes": 5},
        },
    )
    assert spy.queues[GEN2].submitted[0]["temporary_seconds"] == 300


async def test_show_temporarily_requires_duration(hass: HomeAssistant, entry) -> None:
    with pytest.raises(probatio.Invalid, match="duration"):
        await _call(hass, "show_temporarily", {"device_id": _device(hass, GEN2), "image_id": "x"})


async def test_restore_calls_queue(hass: HomeAssistant, entry, spy: Spy) -> None:
    result = await _call(hass, "restore", {"device_id": _device(hass, GEN2)})
    assert spy.queues[GEN2].restored == 1
    assert result == {"deliveries": []}


async def test_next_and_previous(hass: HomeAssistant, entry) -> None:
    runtime = entry.runtime_data
    with (
        patch.object(runtime.openapi, "next", new=AsyncMock()) as nxt,
        patch.object(runtime.openapi, "previous", new=AsyncMock()) as prev,
    ):
        await _call(hass, "next", {"device_id": _device(hass, GEN2)})
        await _call(hass, "previous", {"device_id": _device(hass, GEN1)})
    nxt.assert_awaited_once_with(GEN2)
    prev.assert_awaited_once_with(GEN1)


async def test_next_maps_api_errors(hass: HomeAssistant, entry) -> None:
    with (
        patch.object(
            entry.runtime_data.openapi, "next", new=AsyncMock(side_effect=ApiBudgetError("x"))
        ),
        pytest.raises(HomeAssistantError) as err,
    ):
        await _call(hass, "next", {"device_id": _device(hass, GEN2)})
    assert err.value.translation_key == "api_error"


async def test_next_refused_when_capability_missing(hass: HomeAssistant, entry) -> None:
    runtime = entry.runtime_data
    frame = runtime.frames[GEN2]
    caps = {**frame.capabilities, Capability.NEXT_PREVIOUS: Support.UNSUPPORTED}
    runtime.frames[GEN2] = replace(frame, capabilities=caps)
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "next", {"device_id": _device(hass, GEN2)})
    assert err.value.translation_key == "unsupported_for_frame"


async def test_import_media_adds_to_library_album(hass: HomeAssistant, entry) -> None:
    library = entry.runtime_data.library
    album = await library.create_album("Imports")
    changes: list[tuple[str, Any]] = []
    async_dispatcher_connect(hass, SIGNAL_CHANGED, callback(lambda *change: changes.append(change)))
    with patch(
        "custom_components.artframe_studio.services.async_fetch_image",
        new=AsyncMock(return_value=png((5, 5, 5))),
    ):
        result = await _call(
            hass,
            "import_media",
            {"url": "https://example.com/a.png", "album_id": album.id, "title": "From web"},
        )
    image = await library.get(result["image_id"])
    assert (image.title, image.albums, image.source) == ("From web", [album.id], "import")
    assert (result["width"], result["height"]) == (60, 80)
    # The panel and the library sensor hear about the new image like after an upload.
    assert ("images", {"change": "upsert", "image_ids": [image.id]}) in changes


async def test_import_media_rejects_non_image_and_unknown_album(hass: HomeAssistant, entry) -> None:
    with patch(
        "custom_components.artframe_studio.services.async_fetch_image",
        new=AsyncMock(return_value=b"<html>"),
    ):
        with pytest.raises(ServiceValidationError) as err:
            await _call(hass, "import_media", {"url": "https://example.com/a"})
        assert err.value.translation_key == "invalid_image"
        with pytest.raises(ServiceValidationError) as err:
            await _call(hass, "import_media", {"url": "https://example.com/a", "album_id": "nope"})
        assert err.value.translation_key == "album_not_found"


async def test_start_and_stop_rotation(hass: HomeAssistant, entry, spy: Spy) -> None:
    library = entry.runtime_data.library
    album = await library.create_album("Loop")
    await _call(
        hass,
        "start_rotation",
        {
            "device_id": _device(hass, GEN2),
            "album_id": album.id,
            "interval_minutes": 30,
            "order": "sequential",
        },
    )
    rotation = spy.scheduler.upserted[0]
    assert (rotation.target_type, rotation.target_id, rotation.album_id) == (
        "frame",
        GEN2,
        album.id,
    )
    assert (rotation.interval_minutes, rotation.order, rotation.enabled) == (30, "sequential", True)
    assert rotation.id == f"frame:{GEN2}"
    assert (rotation.album_ids, rotation.source) == ([album.id], "albums")
    await _call(hass, "stop_rotation", {"device_id": _device(hass, GEN2)})
    assert spy.scheduler.enabled == {f"frame:{GEN2}": False}


async def test_rotation_for_a_place_and_validation(hass: HomeAssistant, entry, spy: Spy) -> None:
    library = entry.runtime_data.library
    album = await library.create_album("Loop")
    place = (await entry.runtime_data.places.list())[0]
    await _call(hass, "start_rotation", {"place_id": place.id, "album_id": album.id})
    rotation = spy.scheduler.upserted[0]
    assert (rotation.target_type, rotation.target_id, rotation.interval_minutes) == (
        "place",
        place.id,
        60,
    )
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "start_rotation", {"place_id": place.id, "album_id": "nope"})
    assert err.value.translation_key == "album_not_found"
    with pytest.raises(probatio.Invalid, match="interval_minutes"):
        await _call(
            hass,
            "start_rotation",
            {"place_id": place.id, "album_id": album.id, "interval_minutes": 5},
        )


async def test_rotation_services_are_admin_only(
    hass: HomeAssistant, entry, hass_read_only_user: MockUser
) -> None:
    for name, data in (
        ("stop_rotation", {"place_id": "x"}),
        ("delete_from_frame", {"device_id": "x", "which": "oldest"}),
    ):
        with pytest.raises(Unauthorized):
            await _call(hass, name, data, context=Context(user_id=hass_read_only_user.id))


async def test_delete_from_frame_requires_app_backup(hass: HomeAssistant, entry, spy: Spy) -> None:
    with pytest.raises(ServiceValidationError) as err:
        await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
        )
    assert err.value.translation_key == "delete_needs_app"


@pytest.fixture
def real_sync(hass: HomeAssistant, entry) -> real_frame_sync.FrameSync:
    """Give the frame the real library sync, which the delete service backs up through."""
    runtime = entry.runtime_data
    sync = real_frame_sync.FrameSync(
        hass, runtime.coordinators[GEN2], runtime.library, None, real_frame_sync.SyncPacer(hass)
    )
    runtime.syncs[GEN2] = sync
    return sync


async def test_delete_from_frame_backs_up_album_before_deleting(
    hass: HomeAssistant, entry, spy: Spy, real_sync: real_frame_sync.FrameSync
) -> None:
    runtime = entry.runtime_data
    album = [
        AlbumEntry(
            i,
            i,
            0,
            i == 1,
            "t",
            f"https://img-example.s3.amazonaws.com/{i}",
            f"Bild {i}",
            None,
            False,
        )
        for i in (1, 2)
    ]
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = album
    order: list[str] = []

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        order.append("fetch")
        return png((int(url[-1]) * 40, 10, 10))

    async def delete(device_id: str, which: str) -> tuple[int, int]:
        order.append("delete")
        return (3, 9)

    with (
        patch.object(real_frame_sync, "fetch_bytes", fetch),
        patch.object(runtime.openapi, "delete", delete),
    ):
        result = await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "random"}
        )
    assert order == ["fetch", "fetch", "delete"]
    assert len((await runtime.library.list(None))[0]) == 2
    assert result == {"deleted": [{"device_id": GEN2, "deleted_index": 3, "remaining": 9}]}


async def test_delete_from_frame_backs_up_images_added_during_backup(
    hass: HomeAssistant, entry, spy: Spy, real_sync: real_frame_sync.FrameSync
) -> None:
    runtime = entry.runtime_data

    def item(i: int) -> AlbumEntry:
        return AlbumEntry(
            i, i, 0, False, "t", f"https://img-example.s3.amazonaws.com/{i}", None, None, False
        )

    runtime.app = AsyncMock()
    # Listing 1 and the re-list differ: image 2 arrived while image 1 was copied.
    runtime.app.list_album.side_effect = [[item(1)], [item(1), item(2)], [item(1), item(2)]] * 2
    fetched: list[str] = []

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        fetched.append(url)
        return png((int(url[-1]) * 40, 10, 10))

    delete = AsyncMock(return_value=(1, 1))
    with (
        patch.object(real_frame_sync, "fetch_bytes", fetch),
        patch.object(runtime.openapi, "delete", delete),
    ):
        await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
        )
    assert fetched == [
        "https://img-example.s3.amazonaws.com/1",
        "https://img-example.s3.amazonaws.com/2",
    ]
    delete.assert_awaited_once()


async def test_delete_from_frame_keeps_images_when_backup_fails(
    hass: HomeAssistant, entry, spy: Spy, real_sync: real_frame_sync.FrameSync
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = [
        AlbumEntry(1, 1, 0, False, "t", "https://img-example.s3.amazonaws.com/1", None, None, False)
    ]
    delete = AsyncMock()
    with (
        patch.object(real_frame_sync, "fetch_bytes", AsyncMock(return_value=b"not an image")),
        patch.object(runtime.openapi, "delete", delete),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
        )
    assert err.value.translation_key == "backup_failed"
    delete.assert_not_awaited()


async def test_delete_backed_up_reuses_persistent_map(
    hass: HomeAssistant, entry, spy: Spy, real_sync: real_frame_sync.FrameSync
) -> None:
    """The delete service backs up through the frame sync: saved map, origin, daily tally."""
    runtime = entry.runtime_data
    album = [
        AlbumEntry(7, 1, 0, False, "t", "https://img-example.s3.amazonaws.com/7", None, None, False)
    ]
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = album
    fetched: list[str] = []

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        fetched.append(url)
        return png((90, 10, 10))

    with (
        patch.object(real_frame_sync, "fetch_bytes", fetch),
        patch.object(runtime.openapi, "delete", AsyncMock(return_value=(1, 1))),
    ):
        for _ in range(2):
            await _call(
                hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
            )
    # The second call finds the entry in the map and downloads nothing.
    assert fetched == ["https://img-example.s3.amazonaws.com/7"]
    images = (await runtime.library.list(None))[0]
    assert [(o.device_id, o.album_id) for o in images[0].origins] == [(GEN2, 7)]
    # The map is saved: a fresh sync of the same frame knows the entry after a restart.
    reloaded = real_frame_sync.FrameSync(
        hass, runtime.coordinators[GEN2], runtime.library, None, real_frame_sync.SyncPacer(hass)
    )
    await reloaded.async_load()
    assert reloaded.has_entry(7)
    # The download is booked in the day's tally.
    assert real_sync._pacer._count == 1


async def test_delete_from_frame_refused_for_unknown_model(
    hass: HomeAssistant, entry, spy: Spy
) -> None:
    runtime = entry.runtime_data
    runtime.app = object()
    frame = runtime.frames[GEN2]
    caps = {**frame.capabilities, Capability.DELETE: Support.UNSUPPORTED}
    runtime.frames[GEN2] = replace(frame, capabilities=caps)
    with pytest.raises(ServiceValidationError) as err:
        await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
        )
    assert err.value.translation_key == "unsupported_for_frame"


async def test_services_refuse_when_no_entry_is_loaded(hass: HomeAssistant, entry) -> None:
    await hass.config_entries.async_unload(entry.entry_id)
    with pytest.raises(ServiceValidationError) as err:
        await _call(hass, "restore", {"device_id": "whatever"})
    assert err.value.translation_key == "not_loaded"


def _jpeg(size: tuple[int, int] = (400, 300)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, (90, 20, 20)).save(out, "JPEG")
    return out.getvalue()


async def test_import_media_disk_full_is_not_invalid_image(hass: HomeAssistant, entry) -> None:
    """DiskFullError is a LibraryError, but it must not read as "not a valid image"."""
    with (
        patch(
            "custom_components.artframe_studio.services.async_fetch_image",
            new=AsyncMock(return_value=png()),
        ),
        patch.object(entry.runtime_data.library, "free_bytes", return_value=0),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(hass, "import_media", {"url": "https://example.com/a.png"})
    assert err.value.translation_key == "disk_full"


async def test_import_media_over_pixel_limit(hass: HomeAssistant, entry) -> None:
    """A PNG over the limit is refused with its megapixels, a JPEG is scaled and stored."""
    fetch = "custom_components.artframe_studio.services.async_fetch_image"
    limit = "custom_components.artframe_studio.imaging.MAX_UPLOAD_PIXELS"
    with (
        patch(fetch, new=AsyncMock(return_value=png())),
        patch(limit, 60 * 80 - 1),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(hass, "import_media", {"url": "https://example.com/a.png"})
    assert err.value.translation_key == "image_too_many_pixels"
    assert err.value.translation_placeholders == {"mp": "1"}
    with patch(fetch, new=AsyncMock(return_value=_jpeg())), patch(limit, 400 * 300 - 1):
        result = await _call(hass, "import_media", {"url": "https://example.com/a.jpg"})
    assert (result["width"], result["height"]) == (200, 150)


async def test_delete_from_frame_disk_full_deletes_nothing(
    hass: HomeAssistant, entry, spy: Spy, real_sync: real_frame_sync.FrameSync
) -> None:
    runtime = entry.runtime_data
    runtime.app = AsyncMock()
    runtime.app.list_album.return_value = [
        AlbumEntry(1, 1, 0, False, "t", "https://img-example.s3.amazonaws.com/1", None, None, False)
    ]
    delete = AsyncMock()
    with (
        patch.object(real_frame_sync, "fetch_bytes", AsyncMock(return_value=png())),
        patch.object(runtime.library, "free_bytes", return_value=0),
        patch.object(runtime.openapi, "delete", delete),
        pytest.raises(ServiceValidationError) as err,
    ):
        await _call(
            hass, "delete_from_frame", {"device_id": _device(hass, GEN2), "which": "oldest"}
        )
    assert err.value.translation_key == "disk_full"
    delete.assert_not_awaited()


# Data each admin action's schema accepts, with ids that exist nowhere.
ADMIN_SAMPLES: dict[str, dict[str, Any]] = {
    "start_rotation": {"place_id": "missing", "album_id": "missing"},
    "stop_rotation": {"place_id": "missing"},
    "delete_from_frame": {"device_id": "missing", "which": "oldest"},
    "import_media": {"url": "https://example.com/a.png"},
}


async def test_every_action_has_a_role_and_admin_ones_refuse_users(
    hass: HomeAssistant, entry, hass_read_only_user: MockUser
) -> None:
    from custom_components.artframe_studio.services import SERVICE_ROLES  # noqa: PLC0415

    registered = set(hass.services.async_services_for_domain(DOMAIN))
    assert registered == set(SERVICE_ROLES), "an action without a role in SERVICE_ROLES"
    admin = {name for name, role in SERVICE_ROLES.items() if role == "admin"}
    assert admin == set(ADMIN_SAMPLES)
    for name in sorted(admin):
        with pytest.raises(Unauthorized):
            await _call(
                hass, name, ADMIN_SAMPLES[name], context=Context(user_id=hass_read_only_user.id)
            )
