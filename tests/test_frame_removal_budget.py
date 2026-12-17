"""What removing pictures costs: nothing while a frame is offline, less while it is silent."""

from __future__ import annotations

from datetime import timedelta
from unittest.mock import patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.frame_delete_chosen import async_read_storage
from custom_components.artframe_studio.frame_sweep import async_sweep

from .fakes import FakeApp, FakeFrame, FakeLimiter, FakeOpenApi, frame_info
from .frame_sync_support import (
    frame_counted_fetch,  # noqa: F401
    frame_downloads,  # noqa: F401
    frame_library,  # noqa: F401
)
from .removal_support import (
    Removal,
    leave_behind,
    removal_gen1,  # noqa: F401
    removal_gen2,  # noqa: F401
    removal_rig,  # noqa: F401
    sweep,
)


async def _hours(rig: Removal, freezer: FrozenDateTimeFactory, count: int) -> int:
    """Sweep once an hour. Returns how many releases were sent."""
    before = len(rig.frame.released)
    for _ in range(count):
        freezer.tick(timedelta(hours=1))
        await rig.map.mark_missing(await rig.album())
        await sweep(rig)
    return len(rig.frame.released) - before


async def test_an_offline_frame_is_not_swept(gen1: Removal, freezer) -> None:
    gen1.fill(4)
    await leave_behind(gen1, freezer, 1)
    await gen1.online(False)
    listed = await gen1.album()
    gen1.frame.calls.clear()
    await sweep(gen1, listed)
    assert gen1.frame.calls == []
    await gen1.online(True)
    await sweep(gen1, listed)
    assert len(gen1.frame.released) == 1


async def test_a_delete_on_an_offline_frame_waits_without_a_release(rig: Removal) -> None:
    rig.fill(3)
    await rig.online(False)
    assert (await rig.delete(album_id=1)).state == "pending"
    assert (rig.frame.released, rig.frame.forgotten) == ([], [])
    await rig.online(True)
    await sweep(rig)
    assert (rig.ids(), rig.map.pending) == ([2, 3], set())


async def test_a_release_is_watched_three_times(gen1: Removal) -> None:
    gen1.fill(3)
    gen1.frame.asleep = True
    waits: list[float] = []

    async def pause(seconds: float) -> None:
        waits.append(seconds)

    with patch("custom_components.artframe_studio.frame_delete._pause", pause):
        await gen1.delete(album_id=1)
    assert waits == [5, 10, 20]


async def test_a_silent_frame_is_asked_less_and_less(gen1: Removal, freezer) -> None:
    """After 1, 2, 4, 8 and 16 hours, then once a day, also across a restart."""
    gen1.fill(4)
    await leave_behind(gen1, freezer, 1)
    gen1.frame.asleep = True
    assert await _hours(gen1, freezer, 8) == 4  # at 1, 2, 4 and 8
    await gen1.reload()
    assert await _hours(gen1, freezer, 24) == 2  # at 16 and 32
    assert await _hours(gen1, freezer, 48) == 2
    gen1.frame.asleep = False
    await _hours(gen1, freezer, 24)
    assert gen1.frame.stranded == set()


async def test_a_frame_that_let_go_is_asked_again_at_once(gen1: Removal, freezer) -> None:
    gen1.fill(5)
    await leave_behind(gen1, freezer, 1, 2)
    gen1.frame.asleep = True
    await _hours(gen1, freezer, 2)
    assert (await gen1.delete(album_id=3)).state == "pending"
    gen1.frame.asleep = False
    assert (await gen1.delete(album_id=3)).state == "done"  # a person is never put off
    await _hours(gen1, freezer, 1)
    assert gen1.frame.stranded == set()


async def test_a_frame_back_online_is_asked_again_at_once(gen1: Removal, freezer) -> None:
    gen1.fill(4)
    await leave_behind(gen1, freezer, 1)
    gen1.frame.asleep = True
    await _hours(gen1, freezer, 8)
    await gen1.online(False)
    assert await _hours(gen1, freezer, 1) == 0
    await gen1.reload()
    await gen1.online(True)
    gen1.frame.asleep = False
    assert await _hours(gen1, freezer, 1) == 1


async def test_a_frame_just_read_with_nothing_to_do_costs_no_call(gen1: Removal, freezer) -> None:
    gen1.fill(3)
    await gen1.know()
    await sweep(gen1)
    listed = await gen1.album()
    gen1.frame.calls.clear()
    freezer.tick(timedelta(minutes=59))
    gen1.map.swept_at = None
    await async_sweep(gen1.app, gen1.sync, gen1.info, listed)
    assert gen1.frame.calls == []


@pytest.mark.parametrize("work", ["pending", "left behind"])
async def test_a_frame_just_read_with_work_left_is_swept(gen1: Removal, freezer, work: str) -> None:
    gen1.fill(4)
    if work == "pending":
        await gen1.online(False)
        await gen1.delete(album_id=1)
        await gen1.online(True)
    else:
        await leave_behind(gen1, freezer, 1)
        await async_read_storage(gen1.runtime, gen1.id)
    await async_sweep(gen1.app, gen1.sync, gen1.info, await gen1.album())
    assert len(gen1.frame.released) == 1


@pytest.mark.parametrize(("busy", "minutes"), [(False, 15), (True, 60)])
async def test_the_album_is_listed_less_often_on_a_busy_day(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, freezer, busy: bool, minutes: int
) -> None:
    frame = FakeFrame(aioclient_mock)
    limiter = FakeLimiter()
    limiter.app_calls_ahead = lambda: busy  # type: ignore[method-assign]
    coordinator = FrameCoordinator(
        hass,
        None,
        frame_info(),
        FakeOpenApi(frame),  # type: ignore[arg-type]
        limiter,  # type: ignore[arg-type]
        app=FakeApp(frame),  # type: ignore[arg-type]
    )
    await coordinator.async_refresh()
    freezer.tick(timedelta(minutes=minutes, seconds=-1))
    await coordinator.async_refresh()
    assert frame.list_calls == 1
    freezer.tick(timedelta(seconds=1))
    await coordinator.async_refresh()
    assert frame.list_calls == 2
