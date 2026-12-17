"""A frame's untouched library copies follow the frame's mounting."""

from __future__ import annotations

import asyncio
from dataclasses import replace
import io
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from PIL import Image
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.frame_dedupe import merge_frame_copies
from custom_components.artframe_studio.imaging import upright
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_io import BUFFER_NAME, write_atomic
from custom_components.artframe_studio.models import AlbumEntry, FrameOrigin, LibraryImage
from custom_components.artframe_studio.runtime import SIGNAL_CHANGED, ArtFrameRuntime
from custom_components.artframe_studio.storage import VersionedStore
from custom_components.artframe_studio.sync_start import _repair_then_merge

from .fakes import pattern
from .frame_sync_support import (  # noqa: F401
    Side,
    frame_counted_fetch,
    frame_downloads,
    frame_library,
    frame_pauses,
    imports,
    merge_runtime,
    settle,
)

RAW = pattern(11, (600, 800))


def _reencoded(data: bytes) -> bytes:
    """What a later download of the same picture can look like: same pixels, other bytes."""
    out = io.BytesIO()
    Image.open(io.BytesIO(data)).convert("RGB").save(out, "JPEG", quality=70)
    return out.getvalue()


async def _copy(hass: HomeAssistant, mock: AiohttpClientMocker, library: Library, mounting: int):
    side = Side(hass, mock, library, mounting=mounting, app=False)
    side.frame.show(RAW)
    await side.coordinator.async_refresh()
    await side.sync.import_current()
    return side, (await imports(library))[0]


async def _mount(side: Side, library: Library, mounting: int) -> LibraryImage:
    side.coordinator.frame = replace(side.coordinator.frame, mounting=mounting)
    await side.sync.follow_mounting()
    return (await imports(library))[0]


async def test_copy_records_the_mounting_it_was_turned_with(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    _, image = await _copy(hass, aioclient_mock, library, 90)
    assert [o.mounting for o in image.origins] == [90]


async def test_mounting_90_to_270_turns_the_copy_half_a_turn(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 90)
    after = await _mount(side, library, 270)
    assert after.sha256 != before.sha256
    assert (after.width, after.height) == (800, 600)
    assert [o.mounting for o in after.origins] == [270]
    assert await library.original_bytes(after.id) == upright(RAW, 270)
    # the cached thumbnail and display file follow the new pixels
    assert (await library.get(after.id)).sha256 == after.sha256


async def test_mounting_0_to_90_turns_a_portrait_copy_to_landscape(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    assert (before.width, before.height) == (600, 800)
    after = await _mount(side, library, 90)
    assert (after.width, after.height) == (800, 600)
    assert await library.original_bytes(after.id) == upright(RAW, 90)


async def test_changing_the_mounting_back_turns_the_copy_back(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, _ = await _copy(hass, aioclient_mock, library, 0)
    await _mount(side, library, 90)
    back = await _mount(side, library, 0)
    assert (back.width, back.height) == (600, 800)
    assert [o.mounting for o in back.origins] == [0]
    assert await library.original_bytes(back.id) == RAW


async def test_the_same_mounting_turns_nothing(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 90)
    assert await library.turn_frame_copies(side.info.device_id, 90) == []
    assert (await _mount(side, library, 90)).sha256 == before.sha256


async def test_an_edited_copy_is_left_alone(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    await library.update(before.id, adjustments={"brightness": 0.2})
    after = await _mount(side, library, 90)
    assert (after.sha256, after.width, after.height) == (before.sha256, 600, 800)
    assert [o.mounting for o in after.origins] == [0]


async def test_a_copy_shown_on_two_frames_is_left_alone(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    one, before = await _copy(hass, aioclient_mock, library, 0)
    await library.add_origin(
        before.id, FrameOrigin("AA0000000002", 7, None, before.created_at, mounting=0)
    )
    after = await _mount(one, library, 90)
    assert after.sha256 == before.sha256


async def test_a_copy_without_a_recorded_mounting_is_left_alone(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    old = [replace(o, mounting=None) for o in before.origins]
    library._images[before.id] = replace(before, origins=old)  # a record from before it was kept
    assert await library.turn_frame_copies(side.info.device_id, 90) == []


async def _store(side: Side, raw: bytes, mounting: int, key: str | None = None) -> LibraryImage:
    """Import ``raw`` as the frame would at ``mounting`` (the frame's own setting moves along)."""
    side.coordinator.frame = replace(side.coordinator.frame, mounting=mounting)
    origin = FrameOrigin(side.info.device_id, None, key or f"key{len(raw)}", dt_util.utcnow())
    image_id = await side.sync._store_picture(raw, None, origin, link=False)
    return side.library.image(image_id)


async def test_changing_back_and_reimporting_the_same_picture_makes_no_duplicate(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, first = await _copy(hass, aioclient_mock, library, 0)
    turned = await _mount(side, library, 90)
    assert (await library.original_bytes(turned.id)) == upright(RAW, 90)
    # a re-import of the same raw picture under the new mounting is the turned copy
    again = await _store(side, RAW, 90)
    assert again.id == first.id
    back = await _mount(side, library, 0)
    # no generation loss: the original is the frame's untouched download again
    assert await library.original_bytes(back.id) == RAW
    assert back.sha256 == first.sha256
    assert (await _store(side, RAW, 0)).id == first.id
    assert len(await imports(library)) == 1


async def test_one_bad_original_does_not_stop_the_others(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, tmp_path: Path
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    raws = [pattern(21, (600, 800)), pattern(22, (600, 800)), pattern(23, (600, 800))]
    images = [await _store(side, raw, 0) for raw in raws]
    next(library._dir(images[1].id).glob("original.*")).write_bytes(b"not an image")
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    await side.sync.follow_mounting()
    by_id = {i.id: i for i in await imports(library)}
    assert by_id[images[0].id].width == 800 and by_id[images[2].id].width == 800
    assert by_id[images[1].id].width == 600
    # the sidecars of the turned ones were written: a fresh library reads them turned
    fresh = Library(hass, tmp_path / "library")
    await fresh.load()
    assert [fresh.image(i.id).origins[0].mounting for i in images] == [90, 0, 90]
    # the pass repeats without turning the turned ones twice
    assert await library.turn_frame_copies(side.info.device_id, 90) == []


async def test_a_missing_original_is_skipped_too(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    one, two = await _store(side, pattern(31), 0), await _store(side, pattern(32), 0)
    next(library._dir(one.id).glob("original.*")).unlink()
    assert await library.turn_frame_copies(side.info.device_id, 90) == [two.id]


async def test_start_follows_the_mounting_in_the_background_and_survives_a_bad_copy(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    bad, good = await _store(side, pattern(41), 0), await _store(side, pattern(42), 0)
    next(library._dir(bad.id).glob("original.*")).write_bytes(b"broken")
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    stop = await side.sync.async_start()
    await settle(hass)
    stop()
    assert library.image(good.id).width == 800
    assert library.image(bad.id).width == 600


async def test_a_failing_pass_never_raises(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=90, app=False)
    with patch.object(library, "turn_frame_copies", side_effect=RuntimeError("boom")):
        await side.sync.follow_mounting()
        stop = await side.sync.async_start()
        await settle(hass)
        stop()


async def test_updating_the_mounting_turns_the_copies_through_the_runtime(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    device_id = side.info.device_id
    runtime = SimpleNamespace(
        frames={device_id: side.coordinator.frame},
        coordinators={device_id: side.coordinator},
        queues={},
        syncs={device_id: side.sync},
        panel_names={},
        settings_lock=asyncio.Lock(),
        settings_store=Store(hass, 1, "test_frame_settings"),
        check_frame_update=lambda _id, fields: fields,
    )
    await ArtFrameRuntime.async_update_frame(runtime, device_id, mounting=90)  # type: ignore[arg-type]
    await settle(hass)
    after = (await imports(library))[0]
    assert (after.width, after.height) == (800, 600) and after.sha256 != before.sha256
    # the same value again turns nothing
    await ArtFrameRuntime.async_update_frame(runtime, device_id, mounting=90)  # type: ignore[arg-type]
    await settle(hass)
    assert (await imports(library))[0].sha256 == after.sha256


async def test_a_copy_landing_after_the_change_is_turned_too(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)

    def slow_upright(raw: bytes, mounting: int) -> bytes:
        # the owner changes the mounting while this picture is being prepared
        side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
        return upright(raw, mounting)

    origin = FrameOrigin(side.info.device_id, None, "k", dt_util.utcnow())
    with patch("custom_components.artframe_studio.frame_sync.upright", slow_upright):
        image_id = await side.sync._store_picture(RAW, None, origin, link=False)
    await settle(hass)
    image = library.image(image_id)
    assert (image.width, image.height) == (800, 600)
    assert [o.mounting for o in image.origins] == [90]


async def test_an_edit_or_a_moved_focal_point_keeps_the_copy(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    edited, moved = await _store(side, pattern(51), 0), await _store(side, pattern(52), 0)
    await library.save_edit(edited.id, {"crop": 1}, None)
    await library.update(moved.id, focal=(0.2, 0.7))
    assert await library.turn_frame_copies(side.info.device_id, 90) == []
    assert (library.image(edited.id).width, library.image(moved.id).width) == (600, 600)


async def test_copies_of_one_frame_with_different_mountings_each_follow_their_own(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    old = await _store(side, pattern(61), 0)
    new = await _store(side, pattern(62), 90)
    assert (new.width, new.height) == (800, 600)
    assert await library.turn_frame_copies(side.info.device_id, 90) == [old.id]
    assert (library.image(new.id).width, library.image(old.id).width) == (800, 800)


async def test_a_turn_equal_to_another_image_folds_into_it(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    album = await library.create_album("Wohnzimmer")
    await library.set_image_albums(before.id, [album.id])
    other = await library.add(upright(RAW, 90), title="mine", source="upload")
    folded: dict[str, str] = {}
    assert await library.turn_frame_copies(side.info.device_id, 90, folded) == [before.id]
    assert folded == {before.id: other.id}
    assert library.image(before.id).trashed_at is not None
    kept = library.image(other.id)
    assert kept.trashed_at is None
    assert [(o.device_id, o.mounting) for o in kept.origins] == [(side.info.device_id, 90)]
    assert kept.albums == [album.id]


async def test_a_turn_equal_to_an_image_a_delivery_holds_is_skipped(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    await library.add(upright(RAW, 90), title="mine", source="upload")
    library.pin(before.id, "delivery")
    assert await library.turn_frame_copies(side.info.device_id, 90) == []
    assert library.image(before.id).sha256 == before.sha256


async def test_a_trashed_copy_equal_to_a_trashed_image_is_skipped_quietly(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    caplog: pytest.LogCaptureFixture,
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    other = await library.add(upright(RAW, 90), title="mine", source="upload")
    await library.trash(before.id)
    await library.trash(other.id)
    caplog.clear()
    assert await library.turn_frame_copies(side.info.device_id, 90) == []
    assert library.image(before.id).sha256 == before.sha256
    assert not [r for r in caplog.records if r.levelname == "WARNING"]


async def test_a_live_copy_equal_to_a_trashed_image_still_warns(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    caplog: pytest.LogCaptureFixture,
) -> None:
    side, _before = await _copy(hass, aioclient_mock, library, 0)
    other = await library.add(upright(RAW, 90), title="mine", source="upload")
    await library.trash(other.id)
    caplog.clear()
    assert await library.turn_frame_copies(side.info.device_id, 90) == []
    warned = [r.getMessage() for r in caplog.records if r.levelname == "WARNING"]
    assert any("equals another image" in m for m in warned)


async def test_an_album_entry_linking_a_copy_carries_that_copys_mounting(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)  # not turned yet
    entry = AlbumEntry(5, 0, 0, True, "https://h/k.jpg", "https://h/k.jpg", None, None, False)
    side.sync._map.current["k.jpg"] = before.id
    await side.sync._import_entry(entry, strict=False)
    assert [(o.album_id, o.mounting) for o in library.image(before.id).origins] == [
        (None, 0),
        (5, 0),
    ]


async def _legacy(side: Side, raw: bytes, stored_at: int) -> LibraryImage:
    """A frame copy kept before the mounting was noted (no mounting, no buffer file)."""
    image = await _store(side, raw, stored_at)
    (library_folder(side, image.id) / BUFFER_NAME).unlink(missing_ok=True)
    side.library._images[image.id] = replace(
        image, origins=[replace(o, mounting=None) for o in image.origins]
    )
    return side.library.image(image.id)


def library_folder(side: Side, image_id: str) -> Path:
    return side.library._dir(image_id)


async def test_a_legacy_portrait_copy_on_a_quarter_turn_frame_is_taken_as_stored_at_0(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 0)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    await side.sync.follow_mounting()
    fixed = library.image(legacy.id)
    assert [o.mounting for o in fixed.origins] == [90]
    assert (fixed.width, fixed.height) == (800, 600)
    assert await library.original_bytes(fixed.id) == upright(RAW, 90)


async def test_a_legacy_landscape_copy_on_a_quarter_turn_frame_is_recorded_not_turned(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 90)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    await side.sync.follow_mounting()
    kept = library.image(legacy.id)
    assert [o.mounting for o in kept.origins] == [90]
    assert kept.sha256 == legacy.sha256
    # and it follows the next change from the buffer it gets back (one re-encode, once)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=270)
    await side.sync.follow_mounting()
    assert library.image(legacy.id).width == 800
    assert (library_folder(side, legacy.id) / BUFFER_NAME).is_file()


async def test_legacy_copies_stay_unknown_on_an_upright_frame_and_after_the_first_run(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 0)
    await side.sync.follow_mounting()  # frame at 0: nothing proves how it was stored
    assert [o.mounting for o in library.image(legacy.id).origins] == [None]
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    await side.sync.follow_mounting()
    assert [o.mounting for o in library.image(legacy.id).origins] == [90]
    # the marker is stored: a copy that turns up legacy later is never touched
    later = await _legacy(side, pattern(71), 0)
    await side.sync.follow_mounting()
    assert [o.mounting for o in library.image(later.id).origins] == [None]
    await side.sync._map.save()
    fresh = side.new_sync()
    await fresh.async_load()
    assert fresh._map.mounting_repaired is True


async def test_legacy_copies_on_two_frames_are_never_guessed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 0)
    other = FrameOrigin("AA0000000002", 7, None, legacy.created_at)
    await library.add_origin(legacy.id, other)
    assert await library.record_legacy_mountings(side.info.device_id, 90) == []


def _fail_on(name: str):
    """A ``write_atomic`` that raises for the file called ``name`` and writes the rest."""

    def write(path: Path, data: bytes) -> None:
        if path.name == name:
            raise OSError("disk says no")
        write_atomic(path, data)

    return write


async def _upright_again(
    side: Side, library: Library, image_id: str, *, exact: bool = True
) -> None:
    """A second pass after a failed one leaves the copy upright with the raw pixels intact."""
    assert await library.turn_frame_copies(side.info.device_id, 0) == [image_id]
    after = library.image(image_id)
    assert (after.width, after.height) == (600, 800)
    assert [o.mounting for o in after.origins] == [0]
    # a copy kept before the buffer existed went through one re-encode, so only its shape is exact
    assert not exact or await library.original_bytes(image_id) == RAW
    assert (await library.get(image_id)).sha256 == after.sha256
    assert not (library._dir(image_id) / BUFFER_NAME).exists()
    assert await library.turn_frame_copies(side.info.device_id, 0) == []


async def test_a_failed_thumbnail_write_is_repaired_by_the_next_pass(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 90)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=0)
    with patch("custom_components.artframe_studio.library_io.write_atomic", _fail_on("thumb.webp")):
        assert await library.turn_frame_copies(side.info.device_id, 0) == []
    # raw pixels on disk, the old mounting still recorded, the buffer kept
    assert [o.mounting for o in library.image(before.id).origins] == [90]
    assert (library._dir(before.id) / BUFFER_NAME).is_file()
    await _upright_again(side, library, before.id)


async def test_a_failed_sidecar_write_is_repaired_by_the_next_pass(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 90)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=0)
    with patch.object(library, "_write_sidecar", side_effect=OSError("disk says no")):
        assert await library.turn_frame_copies(side.info.device_id, 0) == []
    # the record is the old one again and the buffer, the only way back, still exists
    kept = library.image(before.id)
    assert (kept.sha256, [o.mounting for o in kept.origins]) == (before.sha256, [90])
    assert (library._dir(before.id) / BUFFER_NAME).is_file()
    await _upright_again(side, library, before.id)


async def test_a_legacy_copy_without_a_buffer_keeps_one_until_its_record_is_written(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 90)  # stored at 90, no buffer file
    library._images[legacy.id] = replace(
        legacy, origins=[replace(o, mounting=90) for o in legacy.origins]
    )
    with patch.object(library, "_write_sidecar", side_effect=OSError("disk says no")):
        assert await library.turn_frame_copies(side.info.device_id, 0) == []
    assert (library._dir(legacy.id) / BUFFER_NAME).is_file()
    await _upright_again(side, library, legacy.id, exact=False)


async def _real_library_shapes(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library, right_raw: bytes
) -> tuple[Side, LibraryImage, LibraryImage]:
    """The owner's library: a frame now at 90, a portrait copy from the first import at mounting 0
    (kept before the mounting was noted) and a landscape copy from a later import at 90."""
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    wrong = await _legacy(side, RAW, 0)
    assert (wrong.width, wrong.height) == (600, 800)
    right = await _store(side, right_raw, 90, "later.jpg")
    assert (right.width, right.height) == (800, 600) and right.id != wrong.id
    one = await library.create_album("Erste")
    two = await library.create_album("Zweite")
    await library.set_image_albums(wrong.id, [one.id])
    await library.set_image_albums(right.id, [two.id])
    return side, wrong, right


async def _start(hass: HomeAssistant, side: Side, library: Library) -> None:
    await _repair_then_merge(hass, merge_runtime(library, side), merge_frame_copies)


async def _marker(hass: HomeAssistant) -> bool:
    data = await VersionedStore(hass, "frame_dedupe", atomic_writes=True).async_load()
    return bool((data or {}).get("merged_v3"))


@pytest.mark.parametrize("encoding", ["same bytes", "re-encoded"])
async def test_start_turns_the_wrong_copy_then_merges_it_into_its_right_twin(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    encoding: str,
) -> None:
    right_raw = RAW if encoding == "same bytes" else _reencoded(RAW)
    side, wrong, right = await _real_library_shapes(hass, aioclient_mock, library, right_raw)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    kinds: list[str] = []
    async_dispatcher_connect(hass, SIGNAL_CHANGED, callback(lambda kind, _d: kinds.append(kind)))
    await _start(hass, side, library)
    assert "albums" in kinds  # the survivor took over the other copy's album
    live = await imports(library)
    assert len(live) == 1
    (survivor,) = live
    assert (survivor.width, survivor.height) == (800, 600)
    # the survivor has both origins (both import keys) and both albums
    assert len(survivor.origins) == 2
    assert {o.mounting for o in survivor.origins} == {90}
    assert len(survivor.albums) == 2
    trashed, _ = await library.list(None, view="trash")
    assert [i.id for i in trashed] == [({wrong.id, right.id} - {survivor.id}).pop()]
    # a second start finds nothing more and the marker is set
    assert await _marker(hass)
    await _start(hass, side, library)
    assert len(await imports(library)) == 1


async def test_the_merge_marker_waits_for_a_failed_repair(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, *_ = await _real_library_shapes(hass, aioclient_mock, library, RAW)
    side.coordinator.frame = replace(side.coordinator.frame, mounting=90)
    with patch.object(library, "record_legacy_mountings", side_effect=RuntimeError("boom")):
        await _start(hass, side, library)
    assert not await _marker(hass)
    assert len(await imports(library)) == 2  # nothing merged against a wrong copy
    await _start(hass, side, library)
    assert await _marker(hass)
    assert len(await imports(library)) == 1


async def test_a_pass_that_turned_copies_runs_the_merge_afterwards(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, _ = await _copy(hass, aioclient_mock, library, 0)
    ran = asyncio.Event()

    async def merge() -> None:
        ran.set()

    side.sync.merge_copies = merge
    await side.sync.follow_mounting()  # nothing to turn
    await settle(hass)
    assert not ran.is_set()
    await _mount(side, library, 90)
    await settle(hass)
    assert ran.is_set()


async def test_a_turned_copy_is_announced_so_the_panel_reloads_its_pictures(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side, before = await _copy(hass, aioclient_mock, library, 0)
    signals: list[tuple[str, list[str]]] = []
    async_dispatcher_connect(
        hass,
        SIGNAL_CHANGED,
        lambda kind, detail: (
            kind == "images" and signals.append((detail["change"], detail["image_ids"]))
        ),
    )
    await _mount(side, library, 90)
    await hass.async_block_till_done()
    assert ("upsert", [before.id]) in signals
    # and the panel's thumbnail and display are made again from the turned pixels
    assert (await library.thumb_bytes(before.id)) != b""
    shape = Image.open(io.BytesIO(await library.display_bytes(before.id))).size
    assert shape[0] > shape[1]


async def test_an_edited_legacy_copy_is_not_recorded(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, library: Library
) -> None:
    side = Side(hass, aioclient_mock, library, mounting=0, app=False)
    legacy = await _legacy(side, RAW, 0)
    await library.update(legacy.id, adjustments={"brightness": 0.2})
    assert await library.record_legacy_mountings(side.info.device_id, 90) == []
    assert [o.mounting for o in library.image(legacy.id).origins] == [None]
