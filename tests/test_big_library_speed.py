"""How long the backend takes with 2000 pictures: one scheduler tick and one library page.

A plain `time.perf_counter` measurement, no benchmark plugin. It reads the real clock, since the
scheduler tests freeze `time`. Each limit is the budget of a tick or a page (50 ms); the quiet ticks
and pages count the best of a few runs, which drops a hiccup of the host.
"""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import replace
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import freezegun.api
from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest

from custom_components.artframe_studio import wire
from custom_components.artframe_studio.const import FRAME_IMPORT_SOURCE
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import (
    Album,
    FrameOrigin,
    LibraryImage,
    Orientation,
)

from .test_scheduler import (
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)

PICTURES = 2000
FRAMES = 12
BUDGET_S = 0.050
RUNS = 5


def _image(n: int, now: datetime) -> LibraryImage:
    return LibraryImage(
        id=f"img-{n:05d}",
        sha256=f"{n:08x}" * 8,
        title=f"Picture {n}",
        description=None,
        albums=["a1"] if n % 3 == 0 else [],
        tags=[],
        source="upload",
        protected=False,
        width=4000 if n % 4 == 0 else 3000,
        height=3000 if n % 4 == 0 else 4000,
        focal=(0.5, 0.5),
        adjustments={},
        created_at=now - timedelta(minutes=n),
    )


def _best(runs: list[float]) -> float:
    return min(runs)


async def _big_library(hass: HomeAssistant, tmp_path: Path) -> Library:
    """The real library with 2000 pictures; the album "big" holds all of them."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    now = dt_util.utcnow()
    library._images = {image.id: image for image in (_image(n, now) for n in range(PICTURES))}
    ids = list(library._images)
    library._albums = {
        "big": Album("big", "Big", None, ids, now),
        "a1": Album("a1", "Album", None, [i for i in ids if int(i[4:]) % 3 == 0], now),
    }
    return library


@pytest.mark.exhaustive
@pytest.mark.parametrize("orientation", [None, "portrait"], ids=["any", "portrait"])
@pytest.mark.parametrize("played", [0, 1900], ids=["round starts", "round nearly over"])
async def test_a_scheduler_tick_over_2000_pictures_takes_under_50_ms(
    hass: HomeAssistant,
    freezer: FrozenDateTimeFactory,
    tmp_path: Path,
    orientation: Orientation | None,
    played: int,
    _unload_schedulers: None,  # noqa: F811
) -> None:
    library = await _big_library(hass, tmp_path)
    devices = tuple(f"F{n}" for n in range(FRAMES))
    scheduler, queues = await _make(
        hass,
        freezer,
        devices=devices,
        library=library,
        share=50000,
        orientation=lambda _d: orientation,
    )
    for n, device in enumerate(devices):
        await scheduler.upsert(
            _rotation(id=f"r{n}", album_id="big", target_id=device, interval_minutes=15)
        )
        # a round that has gone through `played` pictures already (the lists the scheduler keeps)
        key = f"r{n}:big:{orientation}" if orientation else f"r{n}:big"
        scheduler._played[key] = list(library._images)[:played]

    # The harness stores through a recursive check for mocks that costs more than the real write,
    # which runs off the event loop: what is measured is what the tick itself does on the loop.
    async def no_save(_data: Any) -> None:
        return None

    scheduler._store.async_save = no_save  # type: ignore[method-assign, assignment]
    # the tick that finds every frame due: it picks 12 pictures from 2000
    start = freezegun.api.real_perf_counter()
    await scheduler.tick()
    first = freezegun.api.real_perf_counter() - start
    assert sum(len(q.submitted) for q in queues.values()) == FRAMES

    # the ticks of a quiet hour: nothing is due, every minute still looks at every frame
    quiet: list[float] = []
    for _ in range(RUNS):
        freezer.tick(timedelta(minutes=1))
        start = freezegun.api.real_perf_counter()
        await scheduler.tick()
        quiet.append(freezegun.api.real_perf_counter() - start)
    assert sum(len(q.submitted) for q in queues.values()) == FRAMES

    # the answer of the panel's question "when is the next change" for every frame
    asked: list[float] = []
    for _ in range(RUNS):
        start = freezegun.api.real_perf_counter()
        scheduler.next_runs()
        asked.append(freezegun.api.real_perf_counter() - start)

    print(
        f"tick with every frame due {first * 1000:.1f} ms, quiet tick {_best(quiet) * 1000:.1f} ms,"
        f" next_runs {_best(asked) * 1000:.1f} ms"
    )
    assert first < BUDGET_S, f"a tick that picks for {FRAMES} frames took {first * 1000:.1f} ms"
    assert _best(quiet) < BUDGET_S, f"a quiet tick took {_best(quiet) * 1000:.1f} ms"
    assert _best(asked) < BUDGET_S, f"next_runs took {_best(asked) * 1000:.1f} ms"


@pytest.mark.exhaustive
async def test_a_library_page_over_2000_pictures_takes_under_50_ms(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    library = Library(hass, tmp_path / "library")
    await library.load()
    now = dt_util.utcnow()
    library._images = {image.id: image for image in (_image(n, now) for n in range(PICTURES))}
    library._albums = {
        "a1": Album("a1", "Album", None, [i for i in library._images if int(i[4:]) % 3 == 0], now)
    }

    def sign(path: str) -> str:
        return f"{path}?authSig=x"

    first: list[float] = []
    later: list[float] = []
    counted: list[float] = []
    for _ in range(RUNS):
        start = freezegun.api.real_perf_counter()
        page, cursor = await library.list(None, 60)
        entries = [wire.image_entry(i, sign) for i in page]
        first.append(freezegun.api.real_perf_counter() - start)
        assert len(entries) == 60
        start = freezegun.api.real_perf_counter()
        await library.list(cursor, 60)
        later.append(freezegun.api.real_perf_counter() - start)
        start = freezegun.api.real_perf_counter()
        assert library.count() == PICTURES
        counted.append(freezegun.api.real_perf_counter() - start)
    # the page the panel asks with every search keystroke
    searched: list[float] = []
    for _ in range(RUNS):
        start = freezegun.api.real_perf_counter()
        await library.list(None, 60, query="picture 19")
        searched.append(freezegun.api.real_perf_counter() - start)

    print(
        f"first page {_best(first) * 1000:.1f} ms, later page {_best(later) * 1000:.1f} ms,"
        f" count {_best(counted) * 1000:.1f} ms, search {_best(searched) * 1000:.1f} ms"
    )
    assert _best(first) + _best(counted) < BUDGET_S, "the first page and its total took too long"
    assert _best(later) < BUDGET_S
    assert _best(searched) < BUDGET_S


async def _longest_stall(work: Callable[[], Awaitable[object]]) -> float:
    """The longest time the event loop went without running anything else while `work` ran."""
    stalls: list[float] = []
    done = False

    async def probe() -> None:
        last = freezegun.api.real_perf_counter()
        while not done:
            await asyncio.sleep(0)
            now = freezegun.api.real_perf_counter()
            stalls.append(now - last)
            last = now

    task = asyncio.ensure_future(probe())
    await asyncio.sleep(0)
    try:
        await work()
    finally:
        done = True
        await task
    return max(stalls)


@pytest.mark.exhaustive
async def test_no_library_view_over_2000_pictures_takes_over_50_ms_or_holds_the_event_loop(
    hass: HomeAssistant, tmp_path: Path
) -> None:
    """Every filter of the panel's list: album, frame import, trash, words and a late page."""
    library = Library(hass, tmp_path / "library")
    await library.load()
    now = dt_util.utcnow()
    images = [_image(n, now) for n in range(PICTURES)]
    for n, image in enumerate(images):
        if image.albums:
            continue
        if n % 5 == 0:
            images[n] = replace(
                image,
                source=FRAME_IMPORT_SOURCE,
                origins=[FrameOrigin(f"F{n % FRAMES}", 1, None, now)],
            )
        elif n % 7 == 0:
            images[n] = replace(image, trashed_at=now)
    library._images = {image.id: image for image in images}
    library._albums = {
        "a1": Album("a1", "Album", None, [i.id for i in images if i.albums], now),
    }
    names = {f"F{n}": f"Frame {n}" for n in range(FRAMES)}
    views: dict[str, Callable[[], Awaitable[object]]] = {
        "album": lambda: library.list(None, 60, album="a1"),
        "imports": lambda: library.list(None, 60, view="imports", frame_names=names),
        "imports of one frame": lambda: library.list(None, 60, view="imports", frame="F3"),
        "trash": lambda: library.list(None, 60, view="trash"),
        "words in names": lambda: library.list(None, 60, query="frame 3 album", frame_names=names),
        "the last page": lambda: library.list(
            f"{(now - timedelta(minutes=PICTURES - 61)).isoformat()}|img-{PICTURES - 61:05d}", 60
        ),
    }
    report: list[str] = []
    for name, ask in views.items():
        timed: list[float] = []
        for _ in range(RUNS):
            start = freezegun.api.real_perf_counter()
            await ask()
            timed.append(freezegun.api.real_perf_counter() - start)
        stall = await _longest_stall(ask)
        report.append(f"{name} {_best(timed) * 1000:.1f} ms (loop held {stall * 1000:.1f} ms)")
        assert _best(timed) < BUDGET_S, f"{name} took {_best(timed) * 1000:.1f} ms"
        assert stall < BUDGET_S, f"{name} held the event loop {stall * 1000:.1f} ms"
    print("; ".join(report))


@pytest.mark.exhaustive
async def test_a_scheduler_tick_over_2000_pictures_never_holds_the_event_loop_over_50_ms(
    hass: HomeAssistant,
    freezer: FrozenDateTimeFactory,
    tmp_path: Path,
    _unload_schedulers: None,  # noqa: F811
) -> None:
    library = await _big_library(hass, tmp_path)
    devices = tuple(f"F{n}" for n in range(FRAMES))
    scheduler, queues = await _make(hass, freezer, devices=devices, library=library, share=50000)
    for n, device in enumerate(devices):
        await scheduler.upsert(
            _rotation(id=f"r{n}", album_id="big", target_id=device, interval_minutes=15)
        )

    async def no_save(_data: Any) -> None:
        return None

    scheduler._store.async_save = no_save  # type: ignore[method-assign, assignment]
    stall = await _longest_stall(scheduler.tick)
    assert sum(len(q.submitted) for q in queues.values()) == FRAMES
    print(f"event loop held {stall * 1000:.1f} ms by the tick that finds every frame due")
    assert stall < BUDGET_S, f"the tick held the event loop {stall * 1000:.1f} ms"
