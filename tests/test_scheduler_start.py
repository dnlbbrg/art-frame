"""The scheduler's minute tick begins when setup says so, not when the rotations load."""

from __future__ import annotations

from datetime import timedelta
import random
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import async_capture_events, async_fire_time_changed

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.conditions import ConditionEngine
from custom_components.artframe_studio.const import EVENT_SLEEP_ENDED, EVENT_SLEEP_STARTED
from custom_components.artframe_studio.scheduler import RotationScheduler
from custom_components.artframe_studio.sleep import SleepManager

from .rule_support import entity_condition
from .test_scheduler import (
    MONDAY_NOON,
    FakeLibrary,
    FakePlaces,
    FakeQueue,
    _created,
    _make,
    _rotation,
    _unload_schedulers,  # noqa: F401
)

GUEST = "input_boolean.guest"


async def test_the_minute_tick_begins_with_start_not_with_load(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer, started=False)
    # Loaded, but not ticking yet: the queues may still be loading their deliveries.
    assert scheduler._unsub is None
    scheduler.start()
    scheduler.start()
    assert scheduler._unsub is not None
    scheduler.unload()
    assert scheduler._unsub is None
    # A scheduler that never started unloads quietly too.
    scheduler.unload()


async def test_a_condition_turning_true_before_start_runs_no_tick(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.states.async_set(GUEST, "off")
    scheduler, queues = await _make(hass, freezer, started=False)
    await scheduler.upsert(_rotation(conditions=entity_condition(GUEST)))
    # Setup is between load and start: the queues may not have loaded their deliveries yet.
    hass.states.async_set(GUEST, "on")
    await hass.async_block_till_done()
    assert queues["F1"].submitted == []
    assert not scheduler._woken_tasks
    # Once started, the same change wakes a tick again.
    scheduler.start()
    hass.states.async_set(GUEST, "off")
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=20))
    hass.states.async_set(GUEST, "on")
    await hass.async_block_till_done()
    assert len(queues["F1"].submitted) == 1


class Boot:
    """One run of the scheduler, sleep manager and condition engine on stores that survive."""

    def __init__(self, hass: HomeAssistant, queue: FakeQueue) -> None:
        self.hass = hass
        self.queues = {"F1": queue}
        rotations: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.rotations_boot")
        presence: Store[dict[str, Any]] = Store(hass, 1, "artframe_studio.presence_boot")
        self.engine = ConditionEngine(hass, presence, lambda _ids: None)
        self.sleep = SleepManager(
            hass,
            Store(hass, 1, "artframe_studio.sleep_boot"),
            rotations,
            FakePlaces(),  # type: ignore[arg-type]
            lambda: ["F1"],
            is_away=self.engine.presence_away,
            watch_presence=self.engine.watch_presence,
        )
        self.scheduler = RotationScheduler(
            hass,
            rotations,
            self.queues,  # type: ignore[arg-type]
            FakeLibrary({"A": ["i1", "i2", "i3"]}),
            RequestLimiter(hass, 5000),
            FakePlaces(),  # type: ignore[arg-type]
            sleep=self.sleep,
            conditions=self.engine,
            rng=random.Random(1),
        )
        _created.append(self.scheduler)

    async def up(self) -> None:
        """Set up as an entry does: load everything, then let the scheduler start."""
        await self.sleep.async_load()
        await self.scheduler.load()
        self.scheduler.start()

    async def down(self) -> None:
        await self.sleep.async_flush()
        self.scheduler.unload()
        await self.hass.async_block_till_done()


async def test_a_minute_tick_before_home_assistant_started_leaves_a_nobody_home_sleep_alone(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to(MONDAY_NOON)
    hass.states.async_set("person.kim", "home")
    queue = FakeQueue("F1")
    first = Boot(hass, queue)
    await first.up()
    await first.scheduler.upsert(_rotation(interval_minutes=60))
    await first.sleep.set_nobody_home(["F1"], [])
    await first.scheduler.tick()
    hass.states.async_set("person.kim", "not_home")
    freezer.move_to("2026-12-14 12:15:00+00:00")
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    await first.scheduler.tick()
    await first.sleep.keep_picture("F1", "kept", "contain")
    assert first.sleep.asleep("F1", dt_util.now())
    sent = len(queue.submitted)
    await first.down()

    # Home Assistant restarts: the entry is set up, the persons are not there yet and it takes
    # more than a minute until the started event.
    freezer.move_to("2026-12-14 12:20:00+00:00")
    hass.set_state(CoreState.starting)
    hass.states.async_remove("person.kim")
    ended = async_capture_events(hass, EVENT_SLEEP_ENDED)
    started = async_capture_events(hass, EVENT_SLEEP_STARTED)
    second = Boot(hass, queue)
    await second.up()
    freezer.tick(timedelta(minutes=1))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    # No tick ran: the kept picture was not sent into an empty house and no sleep was ended.
    assert len(queue.submitted) == sent
    assert ended == []

    hass.states.async_set("person.kim", "not_home")
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=1))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()
    # The sleep went on where it was: not announced again, the 15 minutes not restarted.
    assert second.sleep.asleep("F1", dt_util.now())
    assert (ended, started) == ([], [])
    assert len(queue.submitted) == sent
    assert await second.sleep.take_kept("F1") == ("kept", "contain")


async def test_start_before_home_assistant_started_begins_ticking_at_the_started_event(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.set_state(CoreState.starting)
    scheduler, _ = await _make(hass, freezer)
    assert scheduler._unsub is None
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    assert scheduler._unsub is not None
    # Unloading after that cancels the interval and leaves the finished start listener alone.
    scheduler.unload()
    assert scheduler._unsub is None


async def test_unload_before_home_assistant_started_never_begins_ticking(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    hass.set_state(CoreState.starting)
    scheduler, _ = await _make(hass, freezer)
    scheduler.unload()
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    assert scheduler._unsub is None
