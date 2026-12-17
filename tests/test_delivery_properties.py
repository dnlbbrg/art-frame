"""Properties and a stateful machine for the delivery queue and the limiter.

Hypothesis is sync, hass is async: every property and the state machine run in a worker
thread and drive coroutines on the hass loop (the bridge).
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime, timedelta
from functools import partial
from pathlib import Path
import random
from typing import Any
from unittest.mock import patch
from zoneinfo import ZoneInfo

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import Event, HomeAssistant
from homeassistant.util import dt as dt_util
from hypothesis import HealthCheck, example, given, settings, strategies as st
from hypothesis.stateful import (
    RuleBasedStateMachine,
    initialize,
    invariant,
    precondition,
    rule,
)
import pytest
from pytest_homeassistant.common import async_fire_time_changed
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import ApiBudgetError
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.const import (
    BUDGET_RESERVE,
    CONFIRM_JITTER,
    CONFIRM_SCHEDULE,
    DELIVERY_EXPIRY_MINUTES,
    EVENT_DELIVERY_FINISHED,
    EVENT_IMAGE_SHOWN,
    HISTORY_LENGTH,
    MAX_DAILY_SHARE,
    MIN_DAILY_SHARE,
)
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import Delivery, DeliveryPhase, LibraryImage

from .delivery_combinations_support import (
    TERMINAL,
    UPLOAD_OUTCOMES,
    Rig,
    call,
    quiesce,
)
from .fakes import pattern
from .machine_support import run_machine_share

PKG = "custom_components.artframe_studio"
LIMITER_KEY = "artframe_studio.limiter"
BERLIN = ZoneInfo("Europe/Berlin")
P = DeliveryPhase
pytestmark = pytest.mark.usefixtures("memoised_cloud_hash")
PROPERTY = {
    "deadline": None,
    "derandomize": True,
    "database": None,
    "suppress_health_check": [HealthCheck.function_scoped_fixture, HealthCheck.too_slow],
}


@pytest.fixture(autouse=True)
def fast_sleep(freezer: FrozenDateTimeFactory) -> Iterator[list[float]]:
    """Confirmation waits move the frozen clock instead of sleeping."""
    waits: list[float] = []

    async def sleep(seconds: float) -> None:
        waits.append(seconds)
        freezer.tick(timedelta(seconds=seconds))

    with patch(f"{PKG}.delivery_confirm._sleep", sleep):
        yield waits


@pytest.fixture
async def library(hass: HomeAssistant, tmp_path: Path) -> AsyncIterator[Library]:
    lib = Library(hass, tmp_path / "library")
    await lib.load()
    yield lib


async def _bridge(run: Any) -> None:
    """Run sync hypothesis code in a thread hass does not track, so block_till_done works."""
    await asyncio.get_running_loop().run_in_executor(None, run)


async def _settle(hass: HomeAssistant) -> None:
    await hass.async_block_till_done(wait_background_tasks=True)


# ---------------------------------------------------------------- confirm waits


async def test_confirm_waits_follow_the_schedule_with_jitter(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    fast_sleep: list[float],
) -> None:
    """At most 8 status calls at 10, 20, 30, 45, 60, 90, 120, 180 s, with jitter."""
    limiter = RequestLimiter(hass, daily_share=10**9)
    rig = Rig(hass, aioclient_mock, library, limiter, "CW0001")
    rig.frame.keep_room = True
    await rig.coordinator.async_refresh()
    image = await library.add(pattern(4000, (90, 120)), title="cw", source="test")
    deltas = [b - a for a, b in zip((0, *CONFIRM_SCHEDULE), CONFIRM_SCHEDULE, strict=False)]

    @settings(max_examples=25, **PROPERTY)  # type: ignore[arg-type]
    @given(seed=st.integers(0, 2**32 - 1))
    def prop(seed: int) -> None:
        fast_sleep.clear()
        rig.frame.pending.clear()
        rig.frame.upload_delay_polls = 99
        polls = rig.confirm_polls
        with patch(f"{PKG}.delivery_confirm.random", random.Random(seed)):
            d = call(hass, rig.queue.submit(image.id, priority=10, source="service"))
            call(hass, _settle(hass))
        assert rig.phase(d.id) is P.UNCONFIRMED
        assert rig.confirm_polls - polls == 8
        assert len(fast_sleep) == 8
        total = 0.0
        for wait, delta, offset in zip(fast_sleep, deltas, CONFIRM_SCHEDULE, strict=True):
            assert (1 - CONFIRM_JITTER) * delta <= wait <= (1 + CONFIRM_JITTER) * delta
            total += wait
            assert (1 - CONFIRM_JITTER) * offset <= total <= (1 + CONFIRM_JITTER) * offset

    await _bridge(prop)
    await rig.queue.async_unload()


# --------------------------------------------------------------------- limiter


def _preload(hass_storage: dict[str, Any], used: int) -> None:
    hass_storage[LIMITER_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": LIMITER_KEY,
        "data": {
            "day": dt_util.now().date().isoformat(),
            "by_kind": {"status": used, "confirm": 0, "command": 0},
        },
    }


async def _acquire(limiter: RequestLimiter, kind: str) -> bool:
    try:
        await limiter.acquire(kind)  # type: ignore[arg-type]
    except ApiBudgetError:
        return False
    return True


async def _used(limiter: RequestLimiter) -> int:
    return limiter.used_today()


async def _interval(limiter: RequestLimiter) -> timedelta:
    return limiter.idle_interval()


async def test_limiter_reserve_is_for_commands_only(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    """Share with a reserve; status and confirm never use the 500 reserve."""
    freezer.move_to("2026-12-10 11:00:00+00:00")

    @settings(max_examples=200, **PROPERTY)  # type: ignore[arg-type]
    @given(
        share=st.integers(MIN_DAILY_SHARE, MAX_DAILY_SHARE),
        below=st.integers(0, MAX_DAILY_SHARE),
        mix=st.lists(st.sampled_from(["status", "confirm", "command", "app"]), max_size=40),
    )
    def prop(share: int, below: int, mix: list[str]) -> None:
        used = max(0, share - below)
        _preload(hass_storage, used)
        limiter = RequestLimiter(hass, share)
        assert call(hass, _acquire(limiter, "app"))  # loads the stored count
        for kind in mix:
            limit = share - BUDGET_RESERVE if kind in ("status", "confirm") else share
            want = kind == "app" or used < limit
            assert call(hass, _acquire(limiter, kind)) is want, (kind, used, share)
            if want and kind != "app":
                used += 1
        assert call(hass, _used(limiter)) == used
        call(hass, limiter.async_save())

    await _bridge(prop)


async def test_limiter_day_ends_at_berlin_midnight(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    """used_today counts since local midnight (Europe/Berlin), across DST changes too."""
    await hass.config.async_set_time_zone("Europe/Berlin")

    @settings(max_examples=150, **PROPERTY)  # type: ignore[arg-type]
    @given(
        start=st.datetimes(min_value=datetime(2026, 1, 1), max_value=datetime(2026, 12, 30)),
        gap=st.integers(1, 3000),
        count=st.integers(1, 5),
    )
    @example(start=datetime(2026, 3, 28, 22, 30), gap=60, count=2)
    @example(start=datetime(2026, 3, 28, 22, 59), gap=1, count=1)
    @example(start=datetime(2026, 10, 24, 21, 59), gap=2, count=3)
    @example(start=datetime(2026, 10, 24, 22, 30), gap=90, count=1)
    def prop(start: datetime, gap: int, count: int) -> None:
        first = start.replace(tzinfo=UTC)
        later = first + timedelta(minutes=gap)
        hass_storage.pop(LIMITER_KEY, None)
        freezer.move_to(first)
        limiter = RequestLimiter(hass, 5000)
        for _ in range(count):
            assert call(hass, _acquire(limiter, "status"))
        freezer.move_to(later)
        same_day = first.astimezone(BERLIN).date() == later.astimezone(BERLIN).date()
        assert call(hass, _used(limiter)) == (count if same_day else 0), (first, later)
        call(hass, limiter.async_save())

    await _bridge(prop)


async def test_limiter_idle_tiers(
    hass: HomeAssistant, hass_storage: dict[str, Any], freezer: FrozenDateTimeFactory
) -> None:
    """5 min after activity, 15 min when calm, 30 min once the day passes 70 %."""

    @settings(max_examples=200, **PROPERTY)  # type: ignore[arg-type]
    @given(
        share=st.integers(MIN_DAILY_SHARE, MAX_DAILY_SHARE),
        fraction=st.floats(0, 0.99),
        activity=st.none() | st.integers(0, 9) | st.integers(11, 30),
    )
    def prop(share: int, fraction: float, activity: int | None) -> None:
        freezer.move_to("2026-12-10 11:00:00+00:00")
        used = int(share * fraction)
        _preload(hass_storage, used)
        limiter = RequestLimiter(hass, share)
        assert call(hass, _acquire(limiter, "app"))  # loads the stored count
        if activity is not None:
            assert call(hass, _acquire(limiter, "command"))
            used += 1
            freezer.tick(timedelta(minutes=activity))
        if used > 0.7 * share:
            want = 30
        elif activity is not None and activity < 10:
            want = 5
        else:
            want = 15
        assert call(hass, _interval(limiter)) == timedelta(minutes=want)
        call(hass, limiter.async_save())

    await _bridge(prop)


# ---------------------------------------------------------------- state machine

PRE_UPLOAD = {P.QUEUED, P.PREPARING, P.BACKING_UP, P.EVICTING}


class DeliveryMachine(RuleBasedStateMachine):
    """Random walks over the queue with the fake cloud; invariants V1..V8."""

    hass: HomeAssistant
    mock: AiohttpClientMocker
    library: Library
    freezer: FrozenDateTimeFactory
    images: list[LibraryImage]
    runs = 0

    @initialize()
    def start(self) -> None:
        DeliveryMachine.runs += 1
        limiter = RequestLimiter(self.hass, daily_share=10**9)
        self.rig = Rig(self.hass, self.mock, self.library, limiter, f"SM{self.runs:04d}")
        call(self.hass, self.rig.coordinator.async_refresh())
        self.loaded = True
        self.latest: dict[str, Delivery] = {}
        self.phases: dict[str, set[DeliveryPhase]] = {}
        self.final: dict[str, DeliveryPhase] = {}
        self.broken: list[str] = []
        self.events: list[Event] = []
        self.ids: list[str] = []
        self.seed = 50_000 + 1000 * self.runs

        async def add() -> None:
            self.rig.queue.async_add_listener(self._track)

        call(self.hass, add())

        async def listen() -> Any:
            def on_event(event: Event) -> None:
                if event.data.get("device_id") == self.rig.info.device_id:
                    self.events.append(event)

            return [
                self.hass.bus.async_listen(EVENT_IMAGE_SHOWN, on_event),
                self.hass.bus.async_listen(EVENT_DELIVERY_FINISHED, on_event),
            ]

        self.unsubs = call(self.hass, listen())

    def _track(self, d: Delivery) -> None:
        before = self.final.get(d.id)
        if before is not None and d.phase is not before:
            self.broken.append(f"V4 {d.id} left {before} for {d.phase}")
        self.latest[d.id] = d
        self.phases.setdefault(d.id, set()).add(d.phase)
        if d.phase in TERMINAL:
            self.final[d.id] = d.phase
            if d.phase is P.EXPIRED and self.phases[d.id] & {P.UPLOADING, P.CONFIRMING}:
                self.broken.append(f"V5 {d.id} expired after the upload")

    def _quiesce(self) -> None:
        if self.loaded:
            call(self.hass, quiesce(self.hass, self.rig))

    def _release(self) -> None:
        gate = self.rig.frame.hold_before_send
        self.rig.frame.hold_before_send = None
        if gate is not None:
            self.hass.loop.call_soon_threadsafe(gate.set)

    @precondition(lambda self: self.loaded)
    @rule(
        image=st.integers(0, 5),
        priority=st.sampled_from([0, 5, 10]),
        source=st.sampled_from(["schedule", "service", "panel"]),
        fit=st.sampled_from(["cover", "contain"]),
        temporary=st.sampled_from([None, 10, 600]),
    )
    def submit(
        self, image: int, priority: int, source: str, fit: str, temporary: int | None
    ) -> None:
        d = call(
            self.hass,
            self.rig.queue.submit(
                self.images[image].id,
                priority=priority,
                source=source,
                fit=fit,  # type: ignore[arg-type]
                temporary_seconds=temporary,
            ),
        )
        self.ids.append(d.id)
        limit = dt_util.utcnow() - timedelta(minutes=DELIVERY_EXPIRY_MINUTES)
        for other in self.rig.queue._deliveries.values():
            if (
                other.phase in PRE_UPLOAD
                and other.created_at < limit
                and other.id != self.rig.queue._current_id
            ):
                self.broken.append(f"V5 {other.id} pre-upload after 30 min")
        self._quiesce()

    @precondition(lambda self: self.loaded and bool(self.ids))
    @rule(pick=st.integers(0, 1000))
    def cancel(self, pick: int) -> None:
        delivery_id = self.ids[pick % len(self.ids)]
        call(self.hass, self.rig.queue.cancel(delivery_id))
        self._quiesce()

    @precondition(lambda self: self.loaded)
    @rule(seconds=st.sampled_from([5, 61, 700, 1900]))
    def advance(self, seconds: int) -> None:
        queue = self.rig.queue
        token = dict(queue._restore_token) if queue._restore_token else None
        before = set(self.latest)
        reported = self.rig.frame.displayed  # what the restore timer's status poll will see
        self.freezer.tick(timedelta(seconds=seconds))

        async def fire() -> None:
            async_fire_time_changed(self.hass)

        call(self.hass, fire())
        self._quiesce()
        restores = [
            k for k in self.latest if k not in before and self.latest[k].source == "restore"
        ]
        # A frame that reports nothing still gets the restore (decided and pinned in
        # test_delivery_combinations).
        changed = reported is not None and reported != token["shown_key"] if token else False
        if token and token.get("shown_key") and changed and restores:
            self.broken.append("V7 restored over a changed frame")

    @precondition(lambda self: self.loaded)
    @rule(what=st.sampled_from(["variant", "other", "nothing"]), image=st.integers(0, 5))
    def cloud_shows(self, what: str, image: int) -> None:
        frame = self.rig.frame
        if what == "variant":

            async def variant() -> bytes:
                _, data = await self.library.variant(self.images[image], self.rig.info, "cover")
                return data

            frame.show(call(self.hass, variant()))
        elif what == "other":
            self.seed += 1
            frame.show(pattern(self.seed, (90, 120)))
        else:
            frame.displayed = None
        call(self.hass, self.rig.coordinator.async_refresh())
        self._quiesce()

    @rule(outcome=st.sampled_from(UPLOAD_OUTCOMES))
    def upload_result(self, outcome: str) -> None:
        self.rig.frame.outcomes.append(outcome)

    @rule(count=st.sampled_from([0, 9, 10]))
    def album_fullness(self, count: int) -> None:
        frame = self.rig.frame
        frame.album.clear()
        self.seed += 20
        frame.fill(count, self.seed, displayed_newest=False)

    @precondition(lambda self: self.loaded)
    @rule(on=st.booleans())
    def hold(self, on: bool) -> None:
        if on and self.rig.frame.hold_before_send is None:

            async def make() -> asyncio.Event:
                return asyncio.Event()

            self.rig.frame.hold_before_send = call(self.hass, make())
        elif not on:
            self._release()
        self._quiesce()

    def _restart(self, app: bool | None = None) -> None:
        # A held upload stays held: the restart cancels the worker at the gate (in flight).
        call(self.hass, self.rig.restart(app=app, listener=self._track))
        self.rig.frame.hold_before_send = None
        self.rig.frame.at_gate = False
        self.loaded = True
        self._quiesce()

    @rule(connected=st.booleans())
    def app(self, connected: bool) -> None:
        # Connecting or dropping the app reloads the entry: a restart with the new client.
        self._restart(app=connected)

    @rule()
    def restart(self) -> None:
        self._restart()

    @precondition(lambda self: self.loaded)
    @rule()
    def unload(self) -> None:
        call(self.hass, self.rig.queue.async_unload())
        self.rig.frame.at_gate = False
        self.loaded = False

    @invariant()
    def no_broken_rule(self) -> None:
        assert self.broken == []

    @invariant()
    def v1_v2_cloud_log(self) -> None:
        assert self.rig.frame.violations == []

    @invariant()
    def v3_one_delivery_on_the_wire(self) -> None:
        busy = [
            d for d in self.rig.queue._deliveries.values() if d.phase in (P.UPLOADING, P.CONFIRMING)
        ]
        assert len(busy) <= 1

    @invariant()
    def v6_history_and_events(self) -> None:
        assert len(self.rig.queue.history()) <= HISTORY_LENGTH
        shown = [e.data["delivery_id"] for e in self.events if e.event_type == EVENT_IMAGE_SHOWN]
        finished = [
            e.data["delivery_id"] for e in self.events if e.event_type == EVENT_DELIVERY_FINISHED
        ]
        assert sorted(shown) == sorted(k for k, p in self.final.items() if p is P.SHOWN)
        assert sorted(finished) == sorted(self.final)

    @invariant()
    def v7_manual_choice_clears_token(self) -> None:
        if not self.loaded:
            return
        # The event order says which delivery was shown last: on the frozen clock two shows can
        # carry the same updated_at.
        shown = [e.data["delivery_id"] for e in self.events if e.event_type == EVENT_IMAGE_SHOWN]
        last = self.latest.get(shown[-1]) if shown else None
        if (
            last is not None
            and not last.temporary_seconds
            and last.priority >= 10
            and self.rig.queue.current() is None
        ):
            assert self.rig.queue.temporary() is None

    @invariant()
    def v8_limiter_matches_requests(self) -> None:
        assert self.rig.booked() == self.rig.frame.counted()

    def teardown(self) -> None:
        if hasattr(self, "rig"):
            self._release()
            call(self.hass, self.rig.queue.async_unload())
            for unsub in getattr(self, "unsubs", []):
                self.hass.loop.call_soon_threadsafe(unsub)


MACHINE_SHARES = 5


@pytest.mark.exhaustive
@pytest.mark.parametrize("share", range(MACHINE_SHARES))
async def test_delivery_state_machine(
    hass: HomeAssistant,
    aioclient_mock: AiohttpClientMocker,
    library: Library,
    freezer: FrozenDateTimeFactory,
    share: int,
) -> None:
    """V1..V8 over random walks (100 per run, split in shares) of submit, cancel, time, cloud,
    outcomes, album, app, restart."""
    DeliveryMachine.hass = hass
    DeliveryMachine.mock = aioclient_mock
    DeliveryMachine.library = library
    DeliveryMachine.freezer = freezer
    DeliveryMachine.images = [
        await library.add(pattern(4100 + i, (90, 120)), title=f"s{i}", source="test")
        for i in range(6)
    ]
    await _bridge(
        partial(
            run_machine_share,
            DeliveryMachine,
            share,
            max_examples=100 // MACHINE_SHARES,
            stateful_step_count=40,
            deadline=None,
            suppress_health_check=PROPERTY["suppress_health_check"],
        )
    )
    await _settle(hass)
