"""A merge never loses a picture, a title or a person's decision, whatever happens around it."""

from __future__ import annotations

import asyncio
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_merge import (
    complete_pending_merges,
    merge_pictures,
)

from .merge_support import frame_copy, merge_library, merge_rt, set_fields, upload  # noqa: F401
from .photo_support import jpeg


async def _reload(hass: HomeAssistant, lib: Library) -> Library:
    """Return a library over the same folder, as after a restart."""
    again = Library(hass, lib.root)
    await again.load()
    return again


async def test_a_keeper_deleted_while_the_merge_waits_takes_no_copy_with_it(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the keeper check removed from ``absorb``: both pictures ended trashed."""
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    async with lib._lock:
        deleting = asyncio.create_task(lib.trash(keeper.id))
        await asyncio.sleep(0)
        merging = asyncio.create_task(
            merge_pictures(
                hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True
            )
        )
        await asyncio.sleep(0)
    await deleting
    result = await merging
    assert result.trashed_ids == []
    assert lib.image(keeper.id).trashed_at is not None
    assert lib.image(loser.id).trashed_at is None
    assert lib.pending_merges() == {}


async def test_a_keeper_deleted_between_two_copies_leaves_the_second_live(
    hass: HomeAssistant, lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Seen failing with the keeper check removed from ``absorb``: the second copy went too."""
    keeper, first, second = [await upload(lib, seed) for seed in (1, 2, 3)]
    absorb = lib.absorb

    async def absorb_then_delete(keeper_id: str, loser_id: str) -> bool:
        done = await absorb(keeper_id, loser_id)
        await lib.trash(keeper_id)
        return done

    monkeypatch.setattr(lib, "absorb", absorb_then_delete)
    result = await merge_pictures(
        hass,
        merge_rt(lib),
        [keeper.id, first.id, second.id],
        keeper_id=keeper.id,
        auto=True,
    )
    assert result.trashed_ids == [first.id]
    assert lib.image(second.id).trashed_at is None
    assert lib.pending_merges() == {}


async def test_a_pair_kept_apart_after_a_failed_merge_is_not_merged_at_the_next_start(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the replay made ``auto=False``: the pair was merged and un-kept."""
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    with (
        patch.object(lib, "_write_sidecar", side_effect=OSError(28, "No space left")),
        pytest.raises(OSError),
    ):
        await merge_pictures(
            hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=False
        )
    assert lib.pending_merges() == {loser.id: keeper.id}
    await lib.keep_apart(keeper.id, loser.id)
    again = await _reload(hass, lib)
    assert await complete_pending_merges(hass, merge_rt(again)) == 0
    assert again.image(loser.id).trashed_at is None
    assert again.kept_apart(keeper.id, loser.id)
    assert again.pending_merges() == {}


async def test_a_picture_restored_before_a_cut_short_merge_resumes_stays_live(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the replay made ``auto=False``: the restored picture went back."""
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await lib.begin_merge(loser.id, keeper.id, auto=False)
    await lib.absorb(keeper.id, loser.id)  # a restart hits before ``end_merge``
    again = await _reload(hass, lib)
    await again.restore(loser.id)
    assert await complete_pending_merges(hass, merge_rt(again)) == 0
    assert again.image(loser.id).trashed_at is None
    assert again.kept_apart(keeper.id, loser.id)
    assert again.pending_merges() == {}


async def test_a_cut_short_merge_of_a_pair_nobody_kept_apart_still_finishes(
    hass: HomeAssistant, lib: Library
) -> None:
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await lib.begin_merge(loser.id, keeper.id, auto=False)
    again = await _reload(hass, lib)
    assert await complete_pending_merges(hass, merge_rt(again)) == 1
    assert again.image(loser.id).trashed_at is not None
    assert again.pending_merges() == {}


async def _optimised(lib: Library, seed: int) -> tuple[Any, bytes]:
    """Store a photo big enough to be optimised: it keeps the hash of the file as received."""
    raw = jpeg((3000, 2000), seed)
    return (await lib.add_upload(raw, title=None, source="upload")).image, raw


async def test_a_restored_picture_answers_to_its_own_file_not_to_the_former_keeper(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing without the hash release in ``restore``: the upload answered with the keeper."""
    (keeper, _), (loser, raw) = await _optimised(lib, 1), await _optimised(lib, 2)
    assert loser.received_sha256
    await merge_pictures(
        hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=False
    )
    assert set(loser.received_sha256) <= set(lib.image(keeper.id).received_sha256)
    await lib.restore(loser.id)
    held = set(lib.image(keeper.id).received_sha256)
    assert not held & {loser.sha256, *loser.received_sha256}
    assert (await lib.add_upload(raw, title=None, source="upload")).image.id == loser.id
    await lib.trash(loser.id)
    await lib.purge_trash(image_ids=[loser.id])
    stored = (await lib.add_upload(raw, title=None, source="upload")).image
    assert stored.id not in (keeper.id, loser.id)


async def test_a_picture_merged_through_a_chain_is_kept_apart_from_every_keeper(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with only the first pair stored: the start merge put the picture back."""
    rt = merge_rt(lib)
    copy, middle, final = await frame_copy(lib, 1), await frame_copy(lib, 2), await upload(lib, 3)
    await merge_pictures(hass, rt, [middle.id, copy.id], keeper_id=middle.id, auto=True)
    await merge_pictures(hass, rt, [final.id, middle.id], keeper_id=final.id, auto=True)
    assert lib.image(copy.id).merged_into == middle.id
    await lib.restore(copy.id)
    assert lib.kept_apart(copy.id, middle.id) and lib.kept_apart(copy.id, final.id)
    result = await merge_pictures(hass, rt, [final.id, copy.id], keeper_id=final.id, auto=True)
    assert result.apart_ids == [copy.id]
    assert lib.image(copy.id).trashed_at is None


async def test_a_file_name_equal_to_a_typed_title_is_not_taken_over(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the name taken over: the title then read as the file name's."""
    keeper = await upload(lib, 1, title="Strand")
    loser = await upload(lib, 2, original_name="Strand.jpg")
    await merge_pictures(hass, merge_rt(lib), [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    after = lib.image(keeper.id)
    assert (after.title, after.title_auto, after.original_name) == ("Strand", False, None)
