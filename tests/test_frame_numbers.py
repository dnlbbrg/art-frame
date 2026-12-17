"""When a number the frame holds is ours, when it is unknown, and when nobody can tell yet."""

from __future__ import annotations

from dataclasses import replace
from datetime import timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory

from custom_components.artframe_studio.api.app_frame import parse_storage
from custom_components.artframe_studio.api.errors import ApiError

from .fakes import pattern
from .frame_sync_support import (
    frame_counted_fetch,  # noqa: F401
    frame_downloads,  # noqa: F401
    frame_library,  # noqa: F401
)
from .removal_support import (
    Removal,
    leave_behind,
    listings_pass,
    removal_gen1,  # noqa: F401
    sweep,
)


async def _held_while_waiting(rig: Removal) -> int:
    """The storage already names a new picture the album still calls waiting."""
    rig.fill(3)
    await rig.know()
    rig.item(1)["waiting"] = True
    index = rig.index(1)
    rig.frame.stranded = {index}
    await sweep(rig)
    return index


async def test_a_status_that_lags_behind_does_not_make_our_picture_unknown(gen1: Removal) -> None:
    await _held_while_waiting(gen1)
    assert gen1.map.unknown == set()
    assert await gen1.refused(album_id=1) == "backup_failed"  # nobody can tell yet
    gen1.item(1)["waiting"] = False
    gen1.frame.stranded = set()
    assert (await gen1.delete(album_id=1)).state == "done"


async def test_an_hour_later_the_number_is_unknown(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    index = await _held_while_waiting(gen1)
    freezer.tick(timedelta(minutes=59))
    await sweep(gen1)
    assert gen1.map.unknown == set()
    await gen1.map.save()
    await gen1.reload()
    freezer.tick(timedelta(minutes=1))
    await sweep(gen1)
    assert gen1.map.unknown == {index}


async def test_a_number_that_left_the_storage_starts_anew(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    index = await _held_while_waiting(gen1)
    freezer.tick(timedelta(hours=1))
    gen1.frame.stranded = set()
    gen1.map.see_storage(await gen1.app.frame_storage(gen1.id))
    gen1.frame.stranded = {index}
    await sweep(gen1)
    assert gen1.map.unknown == set()


async def test_a_number_a_picture_on_the_frame_carried_starts_anew(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    index = await _held_while_waiting(gen1)
    gen1.item(1)["waiting"] = False
    await gen1.map.mark_missing(await gen1.album())
    gen1.item(1)["waiting"] = True
    freezer.tick(timedelta(hours=1))
    await sweep(gen1)
    assert gen1.map.unknown == set()
    assert gen1.map.holders(index) == [1]


async def test_a_number_held_twice_is_never_released(gen1: Removal, freezer) -> None:
    gen1.fill(4)
    [lost] = await leave_behind(gen1, freezer, 1)

    async def twice(device_id: str) -> Any:
        held = sorted(gen1.frame.stored())
        raw = [*held, gen1.index(2), lost, *[0] * 10][:10]
        return parse_storage(
            {"9601": {"value": gen1.frame.selected_index()}, "9606": {"value": raw}}
        )

    with patch.object(gen1.app, "frame_storage", twice):
        assert await gen1.refused(album_id=2) == "backup_failed"
        await sweep(gen1)
    assert (gen1.frame.released, gen1.frame.wakes) == ([], 0)


def test_a_number_held_twice_takes_two_slots() -> None:
    raw = [1, 2, 3, 4, 5, 6, 7, 8, 9, 9]
    assert parse_storage({"9601": {"value": 1}, "9606": {"value": raw}}).full


async def test_only_a_listing_ends_a_gap(gen1: Removal, freezer: FrozenDateTimeFactory) -> None:
    """An older version keeps the records and drops the time of the last listing.

    The backup of a resumed delivery then notes a picture before any listing was judged.
    """
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    gen1.map.listed_at = None
    await gen1.map.save()
    await gen1.reload()
    gen1.frame.add(pattern(900, (90, 120)))
    await gen1.sync.import_entries(await gen1.album(), strict=True)
    await listings_pass(gen1, freezer)
    await sweep(gen1)
    assert (gen1.frame.released, gen1.map.unknown) == ([], {index})


async def test_a_waiting_picture_that_lands_while_it_is_dropped_stays_pending(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    gen1.item(1)["waiting"] = True
    index = gen1.index(1)
    forget = gen1.app.forget_image

    async def lands(device_id: str, number: int) -> None:
        await forget(device_id, number)
        gen1.frame.stranded.add(number)

    with patch.object(gen1.app, "forget_image", lands):
        removed = await gen1.delete(album_id=1)
    assert (removed.state, gen1.map.pending) == ("pending", {1})
    await listings_pass(gen1, freezer)
    await sweep(gen1)
    assert (gen1.frame.released, gen1.frame.stranded) == ([index], set())
    assert (gen1.map.pending, gen1.map.unknown) == (set(), set())


async def test_without_a_reading_after_the_drop_the_number_stays_noted(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    gen1.item(1)["waiting"] = True
    index = gen1.index(1)
    forget = gen1.app.forget_image

    async def lands_unseen(device_id: str, number: int) -> None:
        await forget(device_id, number)
        gen1.frame.stranded.add(number)
        gen1.frame.storage_error = ApiError("190")

    with patch.object(gen1.app, "forget_image", lands_unseen):
        assert (await gen1.delete(album_id=1)).state == "pending"
    gen1.frame.storage_error = None
    await listings_pass(gen1, freezer)
    await sweep(gen1)
    assert (gen1.frame.released, gen1.map.unknown) == ([index], set())


async def test_a_number_that_doubles_after_the_wake_is_not_released(gen1: Removal) -> None:
    gen1.fill(4)
    index = gen1.index(1)
    read = gen1.app.frame_storage

    async def doubled(device_id: str) -> Any:
        found = await read(device_id)
        return replace(found, twice=frozenset({index})) if gen1.frame.wakes else found

    with patch.object(gen1.app, "frame_storage", doubled):
        assert await gen1.refused(album_id=1) == "backup_failed"
    assert (gen1.frame.released, gen1.frame.forgotten) == ([], [])
