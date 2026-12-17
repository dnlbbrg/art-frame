"""A merge leaves no reference to the folded picture: rotation rounds, the nobody home pick."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.library_merge import merge_pictures
from custom_components.artframe_studio.scheduler_picking import PickingMixin
from custom_components.artframe_studio.sleep import SleepManager

from .merge_support import merge_library, merge_rt, upload  # noqa: F401
from .sleep_support import make_sleep
from .test_scheduler import (  # noqa: F401
    FakePlaces,
    _make,
    _rotation,
    _unload_schedulers,
)
from .test_source_modes import Library as ListedLibrary, _run_ticks, _shown


async def test_an_in_order_walk_over_the_library_keeps_its_place_when_the_last_picture_merges(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    """Seen failing with ``_played`` left alone: the walk started again at the oldest picture."""
    ids = [f"p{n}" for n in range(1, 7)]
    library = ListedLibrary({}, library=list(ids))
    scheduler, queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(_rotation(source="library", order="sequential", album_id=""))
    await _run_ticks(scheduler, freezer, 4)
    assert _shown(queues["F1"]) == ids[:4]
    # p4 is folded into p3: it leaves the library list and every reference follows.
    library.library.remove("p4")
    scheduler.repoint_image("p4", "p3")
    await _run_ticks(scheduler, freezer, 2)
    assert _shown(queues["F1"])[4:] == ["p5", "p6"]


def test_a_round_that_holds_both_pictures_keeps_the_later_entry_once() -> None:
    picker = PickingMixin.__new__(PickingMixin)
    picker._shown = {}
    picker._played = {"r:library": ["a", "old", "b", "new"], "r:A": ["old"], "r:B": ["x"]}
    picker._sleep = SimpleNamespace(repoint_image=lambda old, new: None)  # type: ignore[assignment]
    picker.repoint_image("old", "new")
    assert picker._played == {"r:library": ["a", "b", "new"], "r:A": ["new"], "r:B": ["x"]}


async def test_the_picture_kept_while_nobody_is_home_follows_a_merge(
    hass: HomeAssistant, lib: Library
) -> None:
    """Seen failing without the sleep manager's ``repoint_image``: the loser stayed kept."""
    rotations: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_kept")
    sleep = make_sleep(hass, rotations, FakePlaces(), ["F1"])
    keeper, loser = await upload(lib, 1), await upload(lib, 2)
    await sleep.keep_picture("F1", loser.id, "cover")
    await sleep.keep_picture("F2", keeper.id, "contain")
    picker = PickingMixin.__new__(PickingMixin)
    picker._shown, picker._played, picker._sleep = {}, {}, sleep
    rt = merge_rt(lib, scheduler=picker)
    await merge_pictures(hass, rt, [keeper.id, loser.id], keeper_id=keeper.id, auto=True)
    assert await sleep.take_kept("F1") == (keeper.id, "cover")
    assert await sleep.take_kept("F2") == (keeper.id, "contain")
    assert lib.image(loser.id).trashed_at is not None


async def test_the_repointed_kept_picture_survives_a_restart(hass: HomeAssistant) -> None:
    store: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.sleep_kept_restart")
    rotations: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_kept")

    def manager() -> SleepManager:
        return SleepManager(hass, store, rotations, FakePlaces(), lambda: ["F1"])  # type: ignore[arg-type]

    sleep = manager()
    await sleep.async_load()
    await sleep.keep_picture("F1", "loser", "cover")
    sleep.repoint_image("loser", "keeper")
    await sleep.async_flush()
    again = manager()
    await again.async_load()
    assert await again.take_kept("F1") == ("keeper", "cover")
