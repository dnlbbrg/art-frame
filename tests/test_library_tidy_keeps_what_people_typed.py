"""The tidy never loses a typed title, a date or a place, and never settles a failed picture."""

from __future__ import annotations

import asyncio
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant

from custom_components.artframe_studio import library_tidy, library_tidy_steps, photo_facts
from custom_components.artframe_studio.const import TIDY_VERSION
from custom_components.artframe_studio.library import Library

from .merge_support import merge_library, set_fields  # noqa: F401
from .tidy_support import fat, legacy, run, sizes, status_of, tidy_of

PLACE = {"de": "Bielefeld", "en": "Bielefeld", "cc": "DE"}


async def test_a_title_typed_between_plan_and_write_survives_the_titles_phase(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the title check removed from ``Library.set_auto_title``."""
    image = await legacy(lib, fat(1))
    tidy = tidy_of(hass, lib)
    real = tidy._title_changes

    async def typed_meanwhile(*, losers: set[str]) -> dict[str, str]:
        changes = await real(losers=losers)
        assert image.id in changes
        await lib.update(image.id, title="Opa")
        return changes

    with patch.object(tidy, "_title_changes", typed_meanwhile):
        await run(tidy, "apply")
    kept = lib.image(image.id)
    assert (kept.title, kept.title_auto) == ("Opa", False)
    assert status_of(tidy)["result"]["titled"] == 0


async def _look_fails_for(bad_id: str) -> Any:
    real = photo_facts.read_from_path

    def read(path: Any) -> Any:
        if path.parent.name == bad_id:
            raise OSError("the original cannot be read")
        return real(path)

    return read


async def test_a_picture_the_looking_phase_failed_on_keeps_its_original_and_its_exif(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the failed pictures put back into ``_pixel_ids``."""
    bad, good = await legacy(lib, fat(1)), await legacy(lib, fat(2))
    before = sizes(lib)
    tidy = tidy_of(hass, lib)
    read = await _look_fails_for(bad.id)
    with patch.object(library_tidy_steps.photo_facts, "read_from_path", read):
        await run(tidy, "apply")
    after = sizes(lib)
    assert after[bad.id] == before[bad.id] and lib.image(bad.id).sha256 == bad.sha256
    assert after[good.id] < before[good.id]
    assert status_of(tidy)["result"]["failed"] == 1


async def test_a_failed_picture_stays_untidied_so_the_next_run_tries_it_again(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with ``mark_tidied`` given the failed pictures too."""
    bad, good = await legacy(lib, fat(1)), await legacy(lib, fat(2))
    tidy = tidy_of(hass, lib)
    read = await _look_fails_for(bad.id)
    with patch.object(library_tidy_steps.photo_facts, "read_from_path", read):
        await run(tidy, "apply")
    assert (lib.image(bad.id).tidy, lib.image(good.id).tidy) == (0, TIDY_VERSION)
    assert status_of(tidy)["pending"] == 1
    await run(tidy, "apply")
    assert lib.image(bad.id).tidy == TIDY_VERSION and lib.image(bad.id).sha256 != bad.sha256
    assert (status_of(tidy)["state"], status_of(tidy)["pending"]) == ("done", 0)


async def test_a_resumed_run_keeps_the_facts_an_earlier_step_stored(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the facts of the file written straight over the record's."""
    image = await legacy(lib, fat(1, taken=None))  # an original already stripped of its EXIF
    await set_fields(lib, image.id, taken_at="2024-05-01T10:00:00", taken_subsec="12", place=PLACE)
    tidy = tidy_of(hass, lib)
    await run(tidy, "check")
    assert status_of(tidy)["plan"]["titles"][0]["after"] == "Bielefeld · 1 May 2024"
    await run(tidy, "apply")
    kept = lib.image(image.id)
    assert (kept.taken_at, kept.taken_subsec, kept.place) == (
        "2024-05-01T10:00:00",
        "12",
        PLACE,
    )
    assert (kept.title, kept.title_auto) == ("Bielefeld · 1 May 2024", True)


async def test_a_stop_after_the_last_picture_does_not_end_the_next_run_at_once(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the reset of ``_stopping`` removed from the end of ``_guard``."""
    await legacy(lib, fat(1))
    tidy = tidy_of(hass, lib)
    reached, release = asyncio.Event(), asyncio.Event()
    real = lib.mark_tidied

    async def slow(ids: list[str]) -> None:
        reached.set()
        await release.wait()
        await real(ids)

    with patch.object(lib, "mark_tidied", slow):
        await tidy.apply()
        await reached.wait()
        stopping = asyncio.create_task(tidy.stop())  # lands after the last picture
        await asyncio.sleep(0)
        release.set()
        await stopping
    assert status_of(tidy)["state"] == "done" and not tidy._stopping
    await run(tidy, "check")
    assert status_of(tidy)["state"] == "checked"


async def test_a_check_announces_the_duplicates_and_the_titles_phase(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the two ``_announce`` calls of ``_check`` turned back into ``update``."""
    await legacy(lib, fat(1))
    tidy = tidy_of(hass, lib)
    seen: list[str | None] = []

    def record(*_: Any) -> None:
        seen.append(tidy._data["phase"])

    with patch.object(library_tidy, "async_notify_changed", record):
        await run(tidy, "check")
    phases = [p for i, p in enumerate(seen) if p and p not in seen[:i]]
    assert phases == ["looking", "duplicates", "pixels", "titles"]


async def test_the_result_counts_what_the_run_did_not_what_the_check_planned(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing with the check's sizes left in the plan when apply starts."""
    held, broken, done = [await legacy(lib, fat(s)) for s in (1, 2, 3)]
    tidy = tidy_of(hass, lib)
    await run(tidy, "check")
    planned = status_of(tidy)["plan"]["summary"]
    assert planned["smaller"] == 3
    lib.pin(held.id, "delivery")
    real = lib.optimise_stored

    async def refuse(image_id: str, *, write: bool) -> Any:
        if image_id == broken.id and write:
            raise ValueError("cannot be read")
        return await real(image_id, write=write)

    before = sizes(lib)
    with patch.object(lib, "optimise_stored", refuse):
        await run(tidy, "apply")
    result = status_of(tidy)["result"]
    assert (result["smaller"], result["held"], result["failed"]) == (1, 1, 1)
    assert result["bytes_before"] == before[done.id]
    assert result["bytes_after"] == sizes(lib)[done.id] < result["bytes_before"]
