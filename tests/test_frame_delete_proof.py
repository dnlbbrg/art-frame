"""What proves a picture gone, and whose copy stands for a number the frame holds."""

from __future__ import annotations

from datetime import timedelta
from typing import Any
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
import pytest

from custom_components.artframe_studio.api.errors import ApiUnavailableError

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
    removal_gen2,  # noqa: F401
    removal_rig,  # noqa: F401
    sweep,
)


def lists(rig: Removal, *answers: Any) -> Any:
    """Answer the next listings like this (None: the truth), and all later ones truly."""
    real, pending = rig.app.list_album, list(answers)

    async def answer(device_id: str) -> Any:
        listed = await real(device_id)
        wanted = pending.pop(0) if pending else None
        if isinstance(wanted, Exception):
            raise wanted
        return listed if wanted is None else [e for e in listed if e.album_id in wanted]

    return patch.object(rig.app, "list_album", answer)


# ------------------------------------------------------------ whose number is it


@pytest.mark.parametrize("swept", [False, True], ids=["before a sweep", "after a sweep"])
async def test_a_waiting_picture_never_stands_for_an_unrecorded_one(
    gen1: Removal, freezer: FrozenDateTimeFactory, swept: bool
) -> None:
    """The frame holds a picture nobody recorded under the number a new upload got."""
    gen1.fill(3)
    index = gen1.index(1)
    gen1.item(1)["waiting"] = True
    gen1.frame.stranded = {index}
    if swept:
        await gen1.know()
        await sweep(gen1)
        freezer.tick(timedelta(hours=1))
        await sweep(gen1)
        assert gen1.map.unknown == {index}
    assert await gen1.refused(album_id=1) == "backup_failed"
    assert index in gen1.frame.stored()


async def test_a_number_stays_unknown_after_the_waiting_picture_landed(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(3)
    await gen1.know()
    gen1.item(1)["waiting"] = True
    gen1.frame.stranded = {gen1.index(1)}
    await sweep(gen1)
    freezer.tick(timedelta(hours=1))
    await sweep(gen1)
    gen1.item(1)["waiting"] = False
    assert await gen1.refused(album_id=1) == "backup_failed"


@pytest.mark.parametrize("restart", [False, True], ids=["running", "restarted"])
async def test_a_number_seen_before_a_gap_explains_nothing(
    gen1: Removal, freezer: FrozenDateTimeFactory, restart: bool
) -> None:
    """While nobody looked, the frame may have given the number to another picture."""
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    if restart:
        await gen1.reload()
    freezer.tick(timedelta(hours=3))
    await listings_pass(gen1, freezer)
    await sweep(gen1)
    assert gen1.frame.released == []
    assert gen1.map.unknown == {index}


async def test_a_delete_right_after_a_gap_trusts_no_old_number(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    """The first look after the gap is the delete itself, before any background listing."""
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    freezer.tick(timedelta(hours=3))
    gen1.item(2).update(index=index, waiting=True)
    assert await gen1.refused(album_id=2) == "backup_failed"


async def test_empty_listings_do_not_bridge_a_gap(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    for _ in range(3):
        freezer.tick(timedelta(hours=1))
        await gen1.map.mark_missing([])
    await listings_pass(gen1, freezer)
    await sweep(gen1)
    assert (gen1.frame.released, gen1.map.unknown) == ([], {index})


# -------------------------------------------------------------- what counts as done


async def test_an_empty_listing_is_no_proof(rig: Removal) -> None:
    rig.fill(3)
    await rig.know()
    with lists(rig, []):
        removed = await rig.delete(album_id=1)
    assert (removed.state, removed.index) == ("pending", rig.index(1))
    assert (rig.frame.released, rig.map.pending) == ([], {1})
    await sweep(rig)
    assert (rig.ids(), rig.map.pending) == ([2, 3], set())


async def test_a_picture_the_album_lost_is_pending_until_the_frame_drops_it(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    assert (await gen1.delete(album_id=1)).state == "pending"
    assert index in gen1.frame.stored()
    await sweep(gen1)
    assert index not in gen1.frame.stored()
    assert gen1.map.pending == set()
    assert (await gen1.delete(album_id=1)).state == "done"


async def test_a_timed_out_release_stays_pending_though_the_album_lost_the_entry(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    """Dropping it here would leave the picture on the frame as an unknown one for good."""
    gen1.fill(4)
    await gen1.know()
    gen1.frame.asleep = True
    index = gen1.index(1)

    async def album_loses_it() -> None:
        gen1.frame.album.remove(gen1.item(1))
        gen1.frame.stranded = {index}
        gen1.frame.before_delete = None

    gen1.frame.before_delete = album_loses_it
    assert (await gen1.delete(album_id=1)).state == "pending"
    assert gen1.map.pending == {1}
    gen1.frame.asleep = False
    await listings_pass(gen1, freezer)
    await gen1.reload()
    freezer.tick(timedelta(hours=1))
    await sweep(gen1)
    assert gen1.frame.stranded == set()
    assert (gen1.map.pending, gen1.map.unknown) == (set(), set())


@pytest.mark.parametrize("last", [[], [4]], ids=["empty", "partial"])
async def test_a_partial_listing_after_the_delete_is_no_proof(rig: Removal, last: Any) -> None:
    rig.fill(4)
    with lists(rig, None, None, last):
        removed = await rig.delete(album_id=1)
    assert (removed.state, rig.map.pending) == ("pending", {1})


async def test_an_empty_listing_after_a_lost_reply_is_no_proof(gen2: Removal) -> None:
    """It was the only picture, so an empty album would be right, but nobody confirmed it."""
    gen2.fill(1)
    gen2.frame.displayed, gen2.frame.selected = None, 250
    gen2.frame.lose_delete_reply = True
    with lists(gen2, None, None, []):
        assert (await gen2.delete(album_id=1)).state == "pending"


async def test_a_lost_picture_stays_pending_while_the_frame_is_silent(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    await leave_behind(gen1, freezer, 1)
    await gen1.delete(album_id=1)
    gen1.frame.asleep = True
    await sweep(gen1)
    assert gen1.map.pending == {1}


async def test_a_failing_listing_after_the_delete_answers_pending(
    rig: Removal, freezer: FrozenDateTimeFactory
) -> None:
    rig.fill(4)
    with lists(rig, None, None, ApiUnavailableError("HTTP 502")):
        removed = await rig.delete(album_id=1)
    assert (removed.state, len(removed.album)) == ("pending", 3)
    assert len(rig.frame.released) == 1
    await listings_pass(rig, freezer)
    await sweep(rig)
    assert rig.map.pending == set()
    assert len(rig.frame.released) == 1


async def test_a_refused_second_removal_does_not_hide_the_first(rig: Removal) -> None:
    """The picture is on the frame twice; its second place goes on display on the way."""
    rig.fill(4)
    await rig.know()
    image_id = rig.sync.library_copy(1)[0]
    await rig.sync.repoint(rig.sync.library_copy(3)[0], image_id)
    first = rig.index(3)

    async def shown() -> None:
        rig.frame.displayed = rig.item(1)["key"]

    rig.frame.before_delete = shown
    removed = await rig.delete(image_id=image_id)
    assert removed.wire() == {"deleted_index": first, "remaining": 3, "state": "pending"}
    assert (rig.ids(), rig.map.pending) == ([1, 2, 4], {1})


async def test_the_sweep_reads_the_storage_before_the_album(gen1: Removal) -> None:
    gen1.fill(3)
    listed = await gen1.album()
    gen1.frame.calls.clear()
    await sweep(gen1, listed)
    assert gen1.frame.calls == ["storage", "list"]


# ------------------------------------------------------------- what a wake can change


async def test_a_picture_the_wake_put_on_display_is_not_released(gen1: Removal) -> None:
    gen1.fill(3)
    wake = gen1.app.wake_frame

    async def shows_it(device_id: str) -> None:
        await wake(device_id)
        gen1.frame.displayed = gen1.item(1)["key"]

    with patch.object(gen1.app, "wake_frame", shows_it):
        assert await gen1.refused(album_id=1) == "picture_on_display"
    assert (gen1.frame.wakes, gen1.map.pending) == (1, set())


async def test_a_picture_the_frame_dropped_by_itself_needs_no_release(gen1: Removal) -> None:
    gen1.fill(3)

    async def drops_it(device_id: str) -> None:
        gen1.item(1)["dropped"] = True

    with patch.object(gen1.app, "wake_frame", drops_it):
        assert (await gen1.delete(album_id=1)).state == "done"
    assert (gen1.frame.released, gen1.ids()) == ([], [2, 3])


async def test_a_number_promised_to_a_waiting_picture_proves_nothing_gone(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    gen1.fill(4)
    [index] = await leave_behind(gen1, freezer, 1)
    gen1.item(2).update(index=index, waiting=True)
    assert (await gen1.delete(album_id=1)).state == "pending"
    assert index in gen1.frame.stored()


async def test_a_waiting_picture_is_not_taken_for_the_one_shown(gen1: Removal) -> None:
    """3 waits under the number of an unrecorded picture, so the newest one really held is 2."""
    gen1.fill(4)
    await gen1.know()
    gen1.item(3)["waiting"] = True
    gen1.frame.stranded = {gen1.index(3)}
    gen1.item(4)["waiting"] = True
    gen1.frame.selected, gen1.frame.displayed = gen1.index(4), None
    assert gen1.map.unknown == set()
    assert await gen1.refused(album_id=2) == "picture_on_display"


async def test_a_number_given_to_another_picture_is_never_tied_to_the_entry_that_left(
    gen1: Removal, freezer: FrozenDateTimeFactory
) -> None:
    """The waiting entry left the album and its number went to a new picture the frame took: the
    reading that holds the number tells nothing about the entry that left."""
    gen1.fill(3)
    await gen1.know()
    index = gen1.index(1)
    gen1.item(1)["waiting"] = True
    await sweep(gen1)
    await sweep(gen1)
    gen1.frame.album.remove(gen1.item(1))
    gen1.frame.stranded = {index}
    gen1.map.see_storage(await gen1.app.frame_storage(gen1.id))
    assert not gen1.map.entries[1].get("on_frame")
    await listings_pass(gen1, freezer)
    for _ in range(2):
        await sweep(gen1)
        freezer.tick(timedelta(hours=1))
    await sweep(gen1)
    assert gen1.frame.released == []
    assert gen1.map.unknown == {index}
