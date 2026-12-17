"""What happens to a tick that awaits the cloud while a person edits, sends or unloads."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
import contextlib
from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from custom_components.artframe_studio.const import PRIORITY_MANUAL
from custom_components.artframe_studio.models_schedule import Rotation
from custom_components.artframe_studio.scheduler import RotationScheduler

from .test_scheduler import FakeQueue, _make, _rotation, _unload_schedulers  # noqa: F401
from .test_scheduler_woken_tick import SlowLibrary


class Gate:
    """A step of the frame's own next command that stays open until the test lets it go."""

    def __init__(self) -> None:
        self.calls: list[str] = []
        self.reached = asyncio.Event()
        self.open = asyncio.Event()

    async def __call__(self, device_id: str) -> None:
        self.calls.append(device_id)
        self.reached.set()
        await self.open.wait()


@contextlib.asynccontextmanager
async def _busy_tick(scheduler: RotationScheduler, gate: Gate) -> AsyncIterator[asyncio.Task[None]]:
    """Run a tick that is stuck in the step of F1 (rotation "a"); the test acts, then it ends."""
    task = asyncio.ensure_future(scheduler.tick())
    await gate.reached.wait()
    try:
        yield task
    finally:
        gate.open.set()
        await asyncio.gather(task, return_exceptions=True)


async def _two_frames(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, gate: Gate, **hooks: Any
) -> tuple[RotationScheduler, dict[str, FakeQueue]]:
    """F1 steps with its own pictures (slow), "b" sends album pictures to F2 in the same tick."""
    scheduler, queues = await _make(
        hass, freezer, devices=("F1", "F2"), started=False, step=gate, can_step=lambda _d: True,
        **hooks,
    )  # fmt: skip
    await scheduler.upsert(_rotation(id="a", source="frame", album_id=""))
    await scheduler.upsert(_rotation(id="b", target_id="F2"))
    return scheduler, queues


async def test_a_slideshow_deleted_during_a_tick_sends_nothing_after_that(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, queues = await _two_frames(hass, freezer, gate)
    async with _busy_tick(scheduler, gate):
        await scheduler.delete("b")
    assert queues["F2"].submitted == []
    assert "b:F2" not in scheduler._last_run


async def test_a_slideshow_switched_off_during_a_tick_sends_nothing_after_that(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, queues = await _two_frames(hass, freezer, gate)
    async with _busy_tick(scheduler, gate):
        await scheduler.set_enabled("b", False)
    assert queues["F2"].submitted == []


async def test_a_slideshow_edited_during_a_tick_does_not_spend_its_dwell_on_the_old_one(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, queues = await _two_frames(hass, freezer, gate)
    async with _busy_tick(scheduler, gate):
        await scheduler.upsert(_rotation(id="b", target_id="F2", interval_minutes=30))
    # The tick ran on the new setting: one change, with the dwell it now has.
    assert len(queues["F2"].submitted) == 1
    assert scheduler._last_run["b:F2"] is not None


async def test_a_picture_sent_by_hand_during_a_tick_is_not_followed_by_the_slideshow(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, queues = await _two_frames(hass, freezer, gate)
    async with _busy_tick(scheduler, gate):
        freezer.tick(timedelta(minutes=1))
        queues["F2"].add_history("panel", PRIORITY_MANUAL)
    assert queues["F2"].submitted == []
    assert scheduler.paused_until("F2") is not None


async def test_a_picture_sent_by_hand_while_the_slideshow_picks_is_not_followed_by_it(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = SlowLibrary({"A": ["i1", "i2"]})
    scheduler, queues = await _make(hass, freezer, started=False, library=library)
    await scheduler.upsert(_rotation())

    def send_by_hand() -> None:
        freezer.tick(timedelta(minutes=1))
        queues["F1"].add_history("panel", PRIORITY_MANUAL)

    library.during_pick = send_by_hand
    await scheduler.tick()
    assert queues["F1"].submitted == []
    # The change was not spent: the next tick sees the send and pauses for it.
    await scheduler.tick()
    assert scheduler.paused_until("F1") is not None
    assert "r1:F1" not in scheduler._last_run


async def test_unload_waits_for_every_woken_tick_not_only_the_newest(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, _ = await _make(hass, freezer, step=gate, can_step=lambda _d: True)
    await scheduler.upsert(_rotation(source="frame", album_id=""))
    await gate.reached.wait()
    # A save while the first woken tick runs makes a second, waiting for the tick lock.
    scheduler._request_tick()
    woken = set(scheduler._woken_tasks)
    assert len(woken) == 2
    await scheduler.async_unload()
    assert all(task.done() for task in woken)
    assert scheduler._woken_tasks == set()
    gate.open.set()
    await hass.async_block_till_done()
    assert gate.calls == ["F1"]


async def test_an_unloaded_scheduler_leaves_the_store_to_the_one_that_replaced_it(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    gate = Gate()
    scheduler, _ = await _make(
        hass, freezer, devices=("F1", "F2"), step=gate, can_step=lambda _d: True
    )
    await scheduler.upsert(_rotation(id="a", source="frame", album_id=""))
    await scheduler.upsert(_rotation(id="b", target_id="F2"))
    await gate.reached.wait()
    scheduler._request_tick()
    await scheduler.async_unload()
    store: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_test")
    await store.async_save({"rotations": [], "by": "the reloaded scheduler"})
    gate.open.set()
    await hass.async_block_till_done()
    assert (await store.async_load() or {}).get("by") == "the reloaded scheduler"


async def test_a_slideshow_deleted_while_it_picks_sends_nothing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = SlowLibrary({"A": ["i1", "i2"]})
    scheduler, queues = await _make(hass, freezer, started=False, library=library)
    await scheduler.upsert(_rotation())

    deletes: list[asyncio.Task[None]] = []

    def delete_it() -> None:
        deletes.append(asyncio.ensure_future(scheduler.delete("r1")))

    library.during_pick = delete_it
    await scheduler.tick()
    assert queues["F1"].submitted == []
    assert scheduler._idle == set()


@contextlib.contextmanager
def _after_the_run_is_saved(
    scheduler: RotationScheduler, act: Callable[[], Awaitable[None]]
) -> Iterator[None]:
    """Let `act` happen right after the save that records the run, before anything is sent."""
    real_save = scheduler._save
    done = False

    async def save() -> None:
        nonlocal done
        await real_save()
        if not done and "r1:F1" in scheduler._last_run:
            done = True
            await act()

    scheduler._save = save  # type: ignore[method-assign]
    try:
        yield
    finally:
        scheduler._save = real_save  # type: ignore[method-assign]


async def test_a_slideshow_deleted_while_its_run_is_saved_sends_nothing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, started=False)
    await scheduler.upsert(_rotation())
    with _after_the_run_is_saved(scheduler, lambda: scheduler.delete("r1")):
        await scheduler.tick()
    assert queues["F1"].submitted == []
    assert "r1:F1" not in scheduler._last_run


async def test_a_slideshow_edited_while_its_run_is_saved_gives_its_dwell_back(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, started=False)
    await scheduler.upsert(_rotation())
    edited = _rotation(interval_minutes=30)
    with _after_the_run_is_saved(scheduler, lambda: _upsert(scheduler, edited)):
        await scheduler.tick()
    assert queues["F1"].submitted == []
    # Not spent: the edited slideshow changes at the next tick, no dwell later.
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1


async def _upsert(scheduler: RotationScheduler, rotation: Rotation) -> None:
    await scheduler.upsert(rotation)
