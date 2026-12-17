"""The tidy finishes a duplicate a delivery held, and one removed picture never ends a run."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_tidy import LibraryTidy

from .merge_support import merge_library  # noqa: F401
from .tidy_support import fat, legacy, run, status_of, tidy_of


async def test_a_duplicate_held_by_a_delivery_is_merged_by_the_next_run(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the keeper of a held copy marked tidied: the copy found no partner."""
    first, second = await legacy(lib, fat(1)), await legacy(lib, fat(1, quality=90))
    lib.pin(second.id, "delivery")
    tidy = tidy_of(hass, lib)
    await run(tidy, "apply")
    assert [lib.image(i.id).trashed_at for i in (first, second)] == [None, None]
    assert status_of(tidy)["pending"] >= 1
    lib.unpin(second.id, "delivery")
    await run(tidy, "apply")
    result = status_of(tidy)["result"]
    assert (result["groups"], result["merged"]) == (1, 1)
    assert sum(lib.image(i.id).trashed_at is not None for i in (first, second)) == 1


async def test_a_picture_deleted_for_good_during_the_run_does_not_end_it(
    hass: HomeAssistant, lib: Library, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Seen failing with ``library.image`` outside the guard in ``_look``: state "failed"."""
    pictures = [await legacy(lib, fat(seed)) for seed in range(1, 7)]
    last = pictures[-1]
    tidy = tidy_of(hass, lib)
    real = tidy._look
    gone = False

    async def look_and_purge(image_id: str, *, write: bool) -> None:
        nonlocal gone
        if not gone and image_id != last.id:
            # The phase listed the last picture already; it goes before its turn.
            gone = True
            await lib.trash(last.id)
            await lib.purge_trash(image_ids=[last.id])
        await real(image_id, write=write)

    monkeypatch.setattr(tidy, "_look", look_and_purge)
    await run(tidy, "apply")
    status = status_of(tidy)
    assert (status["state"], status["error"]) == ("done", None)
    assert all(lib.image(p.id).tidy for p in pictures[:-1])


async def test_a_title_for_a_picture_deleted_meanwhile_is_skipped(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with ``library.image`` outside the guard in ``_set_title``."""
    picture = await legacy(lib, fat(1))
    tidy = tidy_of(hass, lib)
    await run(tidy, "check")
    await lib.trash(picture.id)
    await lib.purge_trash(image_ids=[picture.id])
    change: tuple[str, str] = (picture.id, "1 May 2024")
    await LibraryTidy._set_title(tidy, change)
    assert tidy._data["progress"]["titled"] == []
    _: Any = None
