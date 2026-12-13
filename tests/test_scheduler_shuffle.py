"""The shuffle: every picture once per round, never the picture a frame already shows."""

from __future__ import annotations

from collections import Counter
from itertools import pairwise
import random
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.scheduler import RotationScheduler

from .sleep_support import make_sleep
from .test_scheduler import (
    FakeLibrary,
    FakePlaces,
    SizedLibrary,
    _created,
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)


def _ids(count: int) -> list[str]:
    return [f"p{n}" for n in range(count)]


async def _pick(scheduler: RotationScheduler, rotation: Any, device: str = "F1") -> str:
    chosen = await scheduler._pick(rotation, dt_util.utcnow(), device)
    assert chosen is not None
    return chosen


async def test_default_rng_is_system_entropy(hass: HomeAssistant) -> None:
    store: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rng_test")
    scheduler = RotationScheduler(
        hass,
        store,
        {},
        FakeLibrary({}),
        RequestLimiter(hass, 5000),
        FakePlaces(),  # type: ignore[arg-type]
        sleep=make_sleep(hass, store, FakePlaces(), {}),
    )
    assert isinstance(scheduler._rng, random.SystemRandom)


async def test_rounds_are_permutations_without_direct_repeat(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    pictures = _ids(7)
    scheduler, _ = await _make(hass, freezer, albums={"A": pictures})
    scheduler._rng = random.SystemRandom()
    rotation = _rotation()
    picks = [await _pick(scheduler, rotation) for _ in range(7000)]
    rounds = [picks[n : n + 7] for n in range(0, len(picks), 7)]
    assert all(sorted(r) == sorted(pictures) for r in rounds)
    assert all(a != b for a, b in pairwise(picks))
    firsts = Counter(r[0] for r in rounds)
    expected = len(rounds) / 7
    chi2 = sum((firsts[p] - expected) ** 2 / expected for p in pictures)
    # 6 degrees of freedom: 30 is far beyond p = 0.0001, so a fair shuffle never trips it.
    assert chi2 < 30


async def test_wall_frames_never_get_their_current_picture_again(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    frames = ("F1", "F2", "F3")
    scheduler, _ = await _make(
        hass,
        freezer,
        albums={"A": _ids(5)},
        devices=frames,
        places={"P": list(frames)},
    )
    scheduler._rng = random.SystemRandom()
    rotation = _rotation(target_type="place", target_id="P")
    last: dict[str, str] = {}
    for _ in range(3000):
        device = random.choice(frames)
        chosen = await _pick(scheduler, rotation, device)
        assert chosen != last.get(device)
        last[device] = chosen


async def test_orientation_round_switch_never_repeats_directly(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hangs = {"F1": "portrait"}
    library = FakeLibrary({})
    library._albums = {"A": ["i1", "i2", "i3", "i4", "l1"]}
    sized = SizedLibrary()
    sized._albums = library._albums
    scheduler, _ = await _make(hass, freezer, library=sized, orientation=hangs.get)
    scheduler._rng = random.SystemRandom()
    rotation = _rotation()
    last = None
    for n in range(1000):
        # Flipping the way the frame hangs flips between the sub-round and the full round.
        hangs["F1"] = "portrait" if n % 3 else "landscape"
        chosen = await _pick(scheduler, rotation)
        assert chosen != last
        last = chosen


async def test_trashed_last_picture_and_pool_changes_never_repeat_directly(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = FakeLibrary({"A": _ids(4)})
    scheduler, _ = await _make(hass, freezer, library=library)
    scheduler._rng = random.SystemRandom()
    rotation = _rotation()
    last = None
    for n in range(600):
        chosen = await _pick(scheduler, rotation)
        assert chosen != last
        last = chosen
        pictures = library._albums["A"]
        if n % 5 == 0 and len(pictures) > 2:
            # the picture on the frame is trashed
            pictures.remove(chosen)
            last = None
        elif n % 7 == 0:
            pictures.append(f"new{n}")
    assert len(library._albums["A"]) >= 2


async def test_pool_of_one_repeats_and_pool_of_two_alternates(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    one, _ = await _make(hass, freezer, albums={"A": ["only"]})
    assert [await _pick(one, _rotation()) for _ in range(4)] == ["only"] * 4
    two, _ = await _make(hass, freezer, albums={"A": ["a", "b"]})
    picks = [await _pick(two, _rotation()) for _ in range(20)]
    assert picks[0::2] == [picks[0]] * 10
    assert picks[1::2] == [picks[1]] * 10
    assert picks[0] != picks[1]


async def test_guard_survives_save_and_load(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    frames = ("F1", "F2", "F3")
    pictures = _ids(5)
    scheduler, queues = await _make(
        hass, freezer, albums={"A": pictures}, devices=frames, places={"P": list(frames)}
    )
    rotation = _rotation(target_type="place", target_id="P")
    last: dict[str, str] = {}
    for n in range(60):
        device = random.choice(frames)
        chosen = await _pick(scheduler, rotation, device)
        assert chosen != last.get(device)
        last[device] = chosen
        await scheduler._save()
        scheduler.unload()
        store: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_test")
        scheduler = RotationScheduler(
            hass,
            store,
            queues,  # type: ignore[arg-type]
            FakeLibrary({"A": pictures}),
            RequestLimiter(hass, 5000),
            FakePlaces({"P": list(frames)}),  # type: ignore[arg-type]
            sleep=make_sleep(hass, store, FakePlaces(), queues),
            rng=random.Random(n),
        )
        await scheduler.load()
        _created.append(scheduler)


async def test_two_rotations_on_one_frame_never_repeat_back_to_back(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer, albums={"A": _ids(3)})
    scheduler._rng = random.SystemRandom()
    first, second = _rotation(id="r1"), _rotation(id="r2")
    picks = [await _pick(scheduler, random.choice((first, second))) for _ in range(2000)]
    assert all(a != b for a, b in pairwise(picks))


async def test_old_rotation_frame_keys_load(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer, albums={"A": _ids(2)})
    await scheduler._store.async_save({"shown": {"r1:F1": "p0"}})
    await scheduler.load()
    assert scheduler._shown == {"F1": "p0"}
    assert await _pick(scheduler, _rotation()) == "p1"
