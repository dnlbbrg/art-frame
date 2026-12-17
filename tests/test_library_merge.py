"""One merge path: what a merge moves, what it never moves, and what points at the keeper after."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_errors import LibraryError
from custom_components.artframe_studio.library_merge import (
    merge_pictures,
)
from custom_components.artframe_studio.models import ImageCredit

from .merge_support import frame_copy, merge_library, merge_rt, set_fields, upload  # noqa: F401
from .photo_support import jpeg


async def test_keeper_takes_album_positions_and_covers(hass: HomeAssistant, lib: Library) -> None:
    keeper, loser, a, b = [await upload(lib, s) for s in (1, 2, 3, 4)]
    first = await lib.create_album("First")
    second = await lib.create_album("Second")
    third = await lib.create_album("Third")
    await lib.set_album_images(
        first.id, [a.id, loser.id, b.id]
    )  # keeper joins at the loser's place
    await lib.set_album_images(second.id, [loser.id, a.id, keeper.id])  # keeper moves up
    await lib.set_album_images(third.id, [a.id, keeper.id, loser.id])  # keeper is earlier already
    await lib.set_album_cover(first.id, loser.id)
    result = await merge_pictures(
        hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True
    )
    assert (result.keeper_id, result.trashed_ids) == (keeper.id, [loser.id])
    members = {x.id: x.image_ids for x in await lib.albums()}
    assert members[first.id] == [a.id, keeper.id, loser.id, b.id]
    assert members[second.id] == [keeper.id, loser.id, a.id]
    assert members[third.id] == [a.id, keeper.id, loser.id]
    covers = {x.id: x.cover_image_id for x in await lib.albums()}
    assert covers[first.id] == keeper.id
    assert set((await lib.get(keeper.id)).albums) == {first.id, second.id, third.id}


async def test_loser_keeps_memberships_for_a_restore(hass: HomeAssistant, lib: Library) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    album = await lib.create_album("Trip")
    await lib.set_image_albums(loser.id, [album.id])
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    trashed = await lib.get(loser.id)
    assert trashed.trashed_at is not None and trashed.albums == [album.id]
    assert [i for i in lib.live_album((await lib.albums())[0]).image_ids] == [keeper.id]
    await lib.restore(loser.id)
    assert set(lib.live_album((await lib.albums())[0]).image_ids) == {keeper.id, loser.id}


async def test_origins_move_and_the_keeper_keeps_its_protection(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2, album=7)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, copy.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert [(o.device_id, o.album_id) for o in after.origins] == [("F1", 7)]
    assert (after.protected, after.source) == (False, "upload")
    gone = await lib.get(copy.id)
    assert gone.protected and gone.trashed_at and gone.merged_into == keeper.id


async def test_keeper_stays_trashable_and_the_trashed_frame_copy_is_its_backup(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, copy.id], keeper_id=keeper.id, auto=True)
    assert lib.backup_of(keeper.id) == copy.id
    # Never purged by age, protected or not the trash keeps the backup.
    await set_fields(lib, copy.id, trashed_at=dt_util.utcnow() - timedelta(days=90))
    assert await lib.purge_trash() == 0
    await lib.trash(keeper.id)
    assert (await lib.get(keeper.id)).trashed_at is not None


async def test_typed_title_and_edit_of_the_same_aspect_move(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper = await upload(lib, 1, description="mine", tags=["a"])
    loser = await upload(lib, 2, title="Opa im Garten", description="theirs", tags=["a", "b"])
    recipe = {"v": 2, "rev": 1, "crops": {}}
    loser = await set_fields(
        lib, loser.id, edit=recipe, adjustments={"brightness": 0.2}, focal=(0.3, 0.4)
    )
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert (after.title, after.title_auto) == ("Opa im Garten", False)
    assert (after.description, after.tags) == ("mine", ["a", "b"])
    assert (after.edit, after.adjustments, tuple(after.focal)) == (
        recipe,
        {"brightness": 0.2},
        (0.3, 0.4),
    )


async def test_a_typed_title_of_the_keeper_stays(hass: HomeAssistant, lib: Library) -> None:
    keeper = await upload(lib, 1, title="Mein Titel")
    loser = await upload(lib, 2, title="Anderer Titel")
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    assert (await lib.get(keeper.id)).title == "Mein Titel"


async def test_an_auto_title_or_a_file_name_is_not_typed(hass: HomeAssistant, lib: Library) -> None:
    # A keeper still named after its file takes the title a person typed on the loser.
    keeper = await upload(lib, 1, title="IMG_1", original_name="IMG_1.jpg")
    typed = await upload(lib, 2, title="Opa im Garten")
    await merge_pictures(hass, merge_rt(lib), [keeper.id, typed.id], keeper_id=keeper.id, auto=True)
    assert (await lib.get(keeper.id)).title == "Opa im Garten"
    # A loser named after its file or by the integration gives nothing to a keeper without title.
    bare = await upload(lib, 3)
    named = await upload(lib, 4, title="IMG_4", original_name="IMG_4.jpg")
    dated = await upload(lib, 5, title="27. Juni 2026", title_auto=True)
    await merge_pictures(
        hass, merge_rt(lib), [bare.id, named.id, dated.id], keeper_id=bare.id, auto=True
    )
    assert (await lib.get(bare.id)).title is None


async def test_a_keeper_with_an_edit_keeps_it(hass: HomeAssistant, lib: Library) -> None:
    keeper = await upload(lib, 1, edit={"v": 2, "rev": 3})
    loser = await upload(lib, 2, edit={"v": 2, "rev": 1}, adjustments={"brightness": 0.2})
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert (after.edit, after.adjustments) == ({"v": 2, "rev": 3}, {})
    assert (await lib.get(loser.id)).edit == {"v": 2, "rev": 1}


async def test_edit_of_another_aspect_stays_with_the_loser(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper = await upload(lib, 1)
    loser = await upload(lib, 2)
    loser = await set_fields(lib, loser.id, edit={"v": 2, "rev": 1}, width=600, height=800)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    assert (await lib.get(keeper.id)).edit is None
    assert (await lib.get(loser.id)).edit == {"v": 2, "rev": 1}


async def test_bytes_of_a_merged_picture_find_the_keeper(hass: HomeAssistant, lib: Library) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    raw = jpeg((800, 600), 2)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert loser.sha256 in after.received_sha256 and after.sha256 not in after.received_sha256
    result = await lib.add_upload(raw, title=None, source="upload")
    assert result.image.id == keeper.id and result.known is not None


async def test_restoring_a_merged_picture_keeps_the_pair_apart(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    await lib.restore(loser.id)
    assert (await lib.get(loser.id)).merged_into is None
    assert lib.kept_apart(keeper.id, loser.id) and lib.backup_of(keeper.id) is None
    result = await merge_pictures(
        hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True
    )
    assert (result.trashed_ids, result.apart_ids) == ([], [loser.id])
    reloaded = Library(hass, lib.root)
    await reloaded.load()
    assert reloaded.kept_apart(keeper.id, loser.id)


async def test_auto_merge_skips_a_pair_kept_apart_and_a_manual_merge_clears_it(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await lib.keep_apart(loser.id, keeper.id)
    auto = await merge_pictures(
        hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True
    )
    assert (auto.trashed_ids, auto.apart_ids) == ([], [loser.id])
    assert lib.pending_merges() == {} and (await lib.get(loser.id)).trashed_at is None
    manual = await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], auto=False)
    assert manual.trashed_ids and not manual.apart_ids
    assert not lib.kept_apart(keeper.id, loser.id)


async def test_the_keeper_of_a_group_is_the_best_picture(hass: HomeAssistant, lib: Library) -> None:
    small = await upload(lib, 1, width=400, height=300)
    big = await upload(lib, 2)
    copy = await frame_copy(lib, 3)
    result = await merge_pictures(hass, merge_rt(lib), [copy.id, big.id, small.id], auto=False)
    assert result.keeper_id == big.id and sorted(result.trashed_ids) == sorted([small.id, copy.id])


async def test_an_unknown_picture_or_a_keeper_in_the_trash_is_refused(
    hass: HomeAssistant, lib: Library
) -> None:
    one, two = await upload(lib, 1), await upload(lib, 2)
    with pytest.raises(LibraryError):
        await merge_pictures(hass, merge_rt(lib), [one.id, "nope"], auto=True)
    with pytest.raises(LibraryError):
        await merge_pictures(hass, merge_rt(lib), [one.id, two.id], keeper_id="nope", auto=True)
    await lib.trash(one.id)
    with pytest.raises(LibraryError):
        await merge_pictures(hass, merge_rt(lib), [one.id, two.id], keeper_id=one.id, auto=True)


async def test_a_loser_without_a_keeper_s_facts_hands_them_over(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the ``_FACTS`` loop removed from ``_absorbed``."""
    credit = ImageCredit("Ada", "https://example.test/ada", "Example", "https://example.test/p")
    place = {"de": "München", "en": "Munich", "cc": "DE"}
    keeper = await upload(lib, 1)
    loser = await upload(
        lib,
        2,
        taken_at="2026-06-27T14:32:05",
        taken_subsec="07",
        place=place,
        credit=credit,
        original_name="IMG_2.jpg",
    )
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert (after.taken_at, after.taken_subsec, after.place) == ("2026-06-27T14:32:05", "07", place)
    assert (after.credit, after.original_name) == (credit, "IMG_2.jpg")


async def test_a_keeper_s_own_facts_are_never_replaced(hass: HomeAssistant, lib: Library) -> None:
    keeper = await upload(lib, 1, taken_at="2026-06-27T10:00:00", original_name="mine.jpg")
    loser = await upload(lib, 2, taken_at="2026-06-28T11:00:00", original_name="theirs.jpg")
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = await lib.get(keeper.id)
    assert (after.taken_at, after.original_name) == ("2026-06-27T10:00:00", "mine.jpg")


async def test_a_merge_that_cannot_be_saved_leaves_no_backup_behind(
    lib: Library,
) -> None:
    """Seen failing with ``_backups`` left out of the snapshot of ``_rollback``."""
    keeper, copy = await upload(lib, 1), await frame_copy(lib, 2)
    with patch.object(lib, "_persist", side_effect=OSError("disk full")), pytest.raises(OSError):
        await lib.absorb(keeper.id, copy.id)
    assert lib.backup_of(keeper.id) is None
    assert (await lib.get(copy.id)).trashed_at is None
