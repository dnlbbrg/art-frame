"""A merge and what lies outside the records: frame backups, variants, queues, a cut short merge."""

from __future__ import annotations

import io
from types import SimpleNamespace
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from PIL import Image
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.delivery import DeliveryQueue
from custom_components.artframe_studio.frame_dedupe import library_twin
from custom_components.artframe_studio.frame_sync_copy import land_picture
from custom_components.artframe_studio.frame_sync_map import SyncMap
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import LibraryError
from custom_components.artframe_studio.library_merge import (
    complete_pending_merges,
    merge_pictures,
)
from custom_components.artframe_studio.models import (
    Delivery,
    DeliveryPhase,
    FrameOrigin,
)
from custom_components.artframe_studio.scheduler_picking import PickingMixin

from .fakes import pattern
from .frame_sync_support import Side
from .merge_support import frame_copy, merge_library, merge_rt, set_fields, upload  # noqa: F401
from .photo_support import jpeg


async def test_strict_backup_accepts_a_keeper_with_a_backup(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2)
    entries = SyncMap(hass, lib, "F1")
    assert not entries.exists(keeper.id, protected=True)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, copy.id], keeper_id=keeper.id, auto=True)
    assert entries.exists(keeper.id, protected=True)
    assert entries.exists(keeper.id)
    lone = await upload(lib, 3)
    assert not entries.exists(lone.id, protected=True)


async def test_strict_backup_after_the_backup_was_purged_stores_a_new_protected_copy(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2)
    raw = pattern(2)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, copy.id], keeper_id=keeper.id, auto=True)
    origin = FrameOrigin("F1", 9, "k9", dt_util.utcnow())
    # With the backup in the trash the bytes land on the keeper, which claims nothing.
    hit = await lib.add(raw, title=None, source=FRAME_IMPORT_SOURCE, protected=True, origin=origin)
    assert hit.id == keeper.id and (hit.protected, hit.source) == (False, "upload")
    assert 9 in [o.album_id for o in hit.origins]
    await lib.purge_trash(image_ids=[copy.id])
    assert lib.backup_of(keeper.id) is None
    fresh = await lib.add(
        raw, title=None, source=FRAME_IMPORT_SOURCE, protected=True, origin=origin
    )
    assert fresh.id not in (keeper.id, copy.id)
    assert (fresh.protected, fresh.source, fresh.merged_into) == (True, FRAME_IMPORT_SOURCE, None)
    assert (await lib.get(keeper.id)).protected is False
    # The next start merge folds it into the keeper again and it becomes the backup once more.
    await merge_pictures(hass, merge_rt(lib), [keeper.id, fresh.id], keeper_id=keeper.id, auto=True)
    assert lib.backup_of(keeper.id) == fresh.id


async def test_frame_picture_of_a_merged_copy_lands_on_the_keeper(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, copy.id], keeper_id=keeper.id, auto=True)

    async def no_twin(*_args: Any, **_kwargs: Any) -> None:
        return None

    origin = FrameOrigin("F1", 5, "k5", dt_util.utcnow())
    from unittest.mock import patch  # noqa: PLC0415

    with patch("custom_components.artframe_studio.frame_sync_copy.library_twin", no_twin):
        landed = await land_picture(
            hass,
            lib,
            None,
            pattern(2),
            pattern(2),
            title=None,
            origin=origin,
            link=True,
            strict=True,
        )
    assert landed == keeper.id
    after = await lib.get(keeper.id)
    assert 5 in [o.album_id for o in after.origins]
    assert (after.protected, after.source) == (False, "upload")


async def test_variants_move_and_a_frame_picture_links_to_the_keeper(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, lib: Library
) -> None:
    side = Side(hass, aioclient_mock, lib, app=False)
    keeper = await lib.add(pattern(1), title="k", source="upload")
    loser = await lib.add(pattern(2), title="l", source="upload")
    _key, variant = await lib.variant(loser, side.info, "cover")
    out = io.BytesIO()
    Image.open(io.BytesIO(variant)).convert("RGB").save(out, "JPEG", quality=70)
    seen = out.getvalue()
    assert await library_twin(hass, lib, seen) == loser.id
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    assert not list(lib.variants_dir(loser.id).glob("*.jpg"))
    assert len(list(lib.variants_dir(keeper.id).glob("*.jpg"))) == 1
    assert await library_twin(hass, lib, seen) == keeper.id


async def test_sync_maps_deliveries_shown_and_scheduler_point_to_the_keeper(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, lib: Library
) -> None:
    side = Side(hass, aioclient_mock, lib, app=False)
    queue = DeliveryQueue(
        hass,
        None,
        side.info,
        side.coordinator,
        side.openapi,  # type: ignore[arg-type]
        None,
        lib,
        sync=side.sync,
    )
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    now = dt_util.utcnow()

    def delivery(id_: str, image_id: str, phase: DeliveryPhase) -> Delivery:
        return Delivery(id_, side.info.device_id, image_id, "v", 1, phase, now, now, "test")

    queue._deliveries = {
        "done": delivery("done", loser.id, DeliveryPhase.SHOWN),
        "other": delivery("other", keeper.id, DeliveryPhase.SHOWN),
    }
    queue._shown_image_id = loser.id
    queue._restore_token = {"image_id": loser.id, "fit": "cover", "due": "", "shown_key": None}
    side.sync._map.entries[3] = {"image_id": loser.id, "object_key": "k", "missing": 0}
    side.sync._map.current["k"] = loser.id
    picker = PickingMixin.__new__(PickingMixin)
    picker._shown = {side.info.device_id: loser.id, "F2": keeper.id}
    picker._played = {}
    picker._sleep = SimpleNamespace(repoint_image=lambda old, new: None)  # type: ignore[assignment]
    rt = merge_rt(lib, syncs={"F1": side.sync}, queues={"F1": queue}, scheduler=picker)
    await merge_pictures(hass, rt, [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    assert {d.id: d.image_id for d in queue.history()} == {"done": keeper.id, "other": keeper.id}
    assert queue._shown_image_id == keeper.id
    assert queue._restore_token is not None and queue._restore_token["image_id"] == keeper.id
    assert side.sync.image_for_key("k") == keeper.id
    assert side.sync._map.entries[3]["image_id"] == keeper.id
    assert picker._shown == {side.info.device_id: keeper.id, "F2": keeper.id}


async def test_an_active_delivery_is_never_repointed(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, lib: Library
) -> None:
    side = Side(hass, aioclient_mock, lib, app=False)
    queue = DeliveryQueue(
        hass,
        None,
        side.info,
        side.coordinator,
        side.openapi,
        None,
        lib,
        sync=side.sync,  # type: ignore[arg-type]
    )
    loser = await upload(lib, 2)
    now = dt_util.utcnow()
    active = Delivery("a", "F1", loser.id, "v", 1, DeliveryPhase.QUEUED, now, now, "test")
    queue._deliveries = {"a": active}
    queue.repoint_image(loser.id, "keeper")
    assert queue._deliveries["a"].image_id == loser.id


async def test_pinned_loser_is_held(hass: HomeAssistant, lib: Library) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2, title="typed")
    lib.pin(loser.id, "delivery")
    result = await merge_pictures(
        hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True
    )
    assert (result.trashed_ids, result.held_ids) == ([], [loser.id])
    assert (await lib.get(loser.id)).trashed_at is None
    assert (await lib.get(keeper.id)).title is None and lib.pending_merges() == {}


async def test_an_interrupted_merge_is_completed_once(hass: HomeAssistant, lib: Library) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    album = await lib.create_album("Trip")
    await lib.set_image_albums(loser.id, [album.id])
    # The restart came after the loser went to the trash and before the references moved.
    assert await lib.begin_merge(loser.id, keeper.id, auto=True)
    assert await lib.absorb(keeper.id, loser.id)
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    assert reloaded.pending_merges() == {loser.id: keeper.id}
    queue = SimpleNamespace(
        repointed=[], repoint_image=lambda old, new: queue.repointed.append((old, new))
    )
    assert await complete_pending_merges(hass, merge_rt(reloaded, queues={"F1": queue})) == 1
    assert queue.repointed == [(loser.id, keeper.id)]
    assert reloaded.pending_merges() == {}
    members = (await reloaded.albums())[0].image_ids
    assert members == [keeper.id, loser.id]
    assert await complete_pending_merges(hass, merge_rt(reloaded)) == 0


async def test_a_pending_merge_of_a_purged_picture_is_dropped(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await lib.begin_merge(loser.id, keeper.id, auto=True)
    await lib.trash(loser.id)
    await lib.purge_trash(image_ids=[loser.id])
    assert await complete_pending_merges(hass, merge_rt(lib)) == 0
    assert lib.pending_merges() == {}


async def test_upload_reports_its_near_duplicate(lib: Library) -> None:
    first = (await lib.add_upload(jpeg((800, 600), 1), title=None, source="upload")).image
    again = await lib.add_upload(jpeg((800, 600), 1, quality=70), title=None, source="upload")
    assert again.image.id != first.id and again.near is not None and again.near.id == first.id
    other = await lib.add_upload(jpeg((800, 600), 2), title=None, source="upload")
    assert other.near is None
    # Neither a picture in the trash nor a pair kept apart counts.
    await lib.trash(first.id)
    assert lib.near_for(again.image.id) is None
    await lib.restore(first.id)
    assert lib.near_for(again.image.id) is not None
    await lib.keep_apart(first.id, again.image.id)
    assert lib.near_for(again.image.id) is None


async def test_a_picture_cannot_be_kept_apart_from_itself_or_from_nothing(lib: Library) -> None:
    one = await upload(lib, 1)
    with pytest.raises(LibraryError):
        await lib.keep_apart(one.id, one.id)
    with pytest.raises(LibraryError):
        await lib.keep_apart(one.id, "nope")
