"""Tests for sleep inside the rotation scheduler."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant.common import async_capture_events

from custom_components.artframe_studio.battery_model import Reason, Status
from custom_components.artframe_studio.battery_runtime import estimate
from custom_components.artframe_studio.const import (
    EVENT_SLEEP_ENDED,
    EVENT_SLEEP_STARTED,
    PRIORITY_MANUAL,
)
from custom_components.artframe_studio.models import (
    DeliveryPhase,
)
from custom_components.artframe_studio.scheduler import RotationScheduler

from .battery_synthetic import simulate
from .rule_support import entity_condition, times, window
from .test_battery_runtime import T0, days

# 2026-12-14 is a Monday.
from .test_scheduler import (
    ALL_DAYS,
    _make,
    _night,
    _rotation,
    _unload_schedulers,  # noqa: F401
)

# ------------------------------------------------------------------------------------ sleep


def _at(text: str) -> datetime:
    return datetime.fromisoformat(f"{text}+00:00")


async def _tick_at(scheduler: RotationScheduler, freezer: FrozenDateTimeFactory, text: str) -> None:
    freezer.move_to(f"{text}+00:00")
    await scheduler.tick()


async def test_asleep_frame_gets_no_scheduled_change(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 23:00:00")
    assert queues["F1"].submitted == []
    # The dwell is not started: the frame is due the minute it wakes.
    assert scheduler._last_run == {}


async def test_wake_sends_one_change_when_slot_was_due(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    for text in ("2026-12-14 22:00:00", "2026-12-15 06:59:00"):
        await _tick_at(scheduler, freezer, text)
    assert len(queues["F1"].submitted) == 1
    await _tick_at(scheduler, freezer, "2026-12-15 07:00:00")
    assert len(queues["F1"].submitted) == 2


async def test_wake_sends_nothing_when_dwell_not_elapsed(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=1440))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 21:30:00")
    for text in ("2026-12-14 22:00:00", "2026-12-15 07:00:00"):
        await _tick_at(scheduler, freezer, text)
    assert len(queues["F1"].submitted) == 1


async def test_wake_sends_nothing_when_rotation_window_closed(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(
        _rotation(interval_minutes=60, **times(window(ALL_DAYS, "08:00", "20:00", "A")))
    )
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.tick()
    for text in ("2026-12-14 22:00:00", "2026-12-15 07:00:00"):
        await _tick_at(scheduler, freezer, text)
    assert len(queues["F1"].submitted) == 1
    await _tick_at(scheduler, freezer, "2026-12-15 08:00:00")
    assert len(queues["F1"].submitted) == 2


async def test_two_rotations_on_one_frame_send_one_change_at_wake(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(id="r1", interval_minutes=60))
    await scheduler.upsert(_rotation(id="r2", interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 2
    for text in ("2026-12-14 22:00:00", "2026-12-15 07:00:00"):
        await _tick_at(scheduler, freezer, text)
    # One change at wake, and the one that stayed quiet restarts its dwell at the wake minute.
    assert len(queues["F1"].submitted) == 3
    assert (
        scheduler._last_run["r1:F1"] == scheduler._last_run["r2:F1"] == _at("2026-12-15 07:00:00")
    )


async def test_daily_rotation_with_slot_in_night_runs_at_wake(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    # Every 15 hours: the next slot after 12:00 falls at 03:00, inside the night.
    await scheduler.upsert(_rotation(interval_minutes=900))
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.tick()
    for text in ("2026-12-14 22:00:00", "2026-12-15 03:00:00"):
        await _tick_at(scheduler, freezer, text)
    assert len(queues["F1"].submitted) == 1
    await _tick_at(scheduler, freezer, "2026-12-15 07:00:00")
    assert len(queues["F1"].submitted) == 2


async def test_no_burst_after_long_away(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.tick()
    await scheduler.sleep.add_hold(("home", None), _at("2026-12-24 00:00:00"), "away")
    for text in ("2026-12-14 13:00:00", "2026-12-20 12:00:00", "2026-12-23 23:59:00"):
        await _tick_at(scheduler, freezer, text)
    assert len(queues["F1"].submitted) == 1
    # Back at the return date: one change, not one for every missed slot.
    await _tick_at(scheduler, freezer, "2026-12-24 00:00:00")
    await _tick_at(scheduler, freezer, "2026-12-24 00:01:00")
    assert len(queues["F1"].submitted) == 2


async def test_sleep_start_cancels_queued_schedule_delivery_with_asleep(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 21:30:00")
    assert len(queues["F1"].submitted) == 1
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    assert queues["F1"].cancelled == [("d0", "asleep")]  # type: ignore[attr-defined]


async def test_cancelled_delivery_restores_last_run_and_counts_skipped(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 20:30:00")
    queues["F1"].set_phase(0, DeliveryPhase.SHOWN)  # type: ignore[attr-defined]
    await _tick_at(scheduler, freezer, "2026-12-14 21:30:00")
    assert scheduler._last_run["r1:F1"] == _at("2026-12-14 21:30:00")
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    # The cancelled change gives its dwell back, and counts as one skipped change.
    assert scheduler._last_run["r1:F1"] == _at("2026-12-14 20:30:00")
    assert scheduler.sleep.skipped("F1", 7, date(2026, 12, 14)) == 1


async def test_sleep_start_keeps_uploading_delivery(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, queued=True)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 21:30:00")
    queues["F1"].set_phase(0, DeliveryPhase.UPLOADING)  # type: ignore[attr-defined]
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    assert queues["F1"].cancelled == []  # type: ignore[attr-defined]
    assert scheduler._last_run["r1:F1"] == _at("2026-12-14 21:30:00")


async def test_next_run_for_frame_skips_sleep(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    freezer.move_to("2026-12-14 23:00:00+00:00")
    found = scheduler.next_run_for_frame("F1")
    assert found is not None
    assert found[0] == _at("2026-12-15 07:00:00")


async def _sleep_event_run(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, scheduler: RotationScheduler
) -> list[Any]:
    """Send at 20:30, fall asleep at 22:30, wake at 06:30: a worked example."""
    events = async_capture_events(hass, EVENT_SLEEP_ENDED)
    await _tick_at(scheduler, freezer, "2026-12-14 20:30:00")
    await _tick_at(scheduler, freezer, "2026-12-14 22:30:00")
    return events


async def test_skipped_count_when_wake_falls_on_grid_slot(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=120))
    await scheduler.sleep.upsert_plan(_night("22:30", "06:30"))
    started = async_capture_events(hass, EVENT_SLEEP_STARTED)
    events = await _sleep_event_run(hass, freezer, scheduler)
    await _tick_at(scheduler, freezer, "2026-12-15 06:30:00")
    await hass.async_block_till_done()
    # Grid slots 22:30, 00:30, 02:30, 04:30, 06:30 are five, the wake change takes the last.
    assert events[0].data["skipped"] == 4
    assert events[0].data["wake_change"] is True
    assert scheduler.sleep.skipped("F1", 7, date(2026, 12, 15)) == 4
    assert len(queues["F1"].submitted) == 2
    assert [e.data["device_id"] for e in started] == ["F1"]


@pytest.mark.parametrize("cause", ["paused", "only_when_off"])
async def test_skipped_count_ignores_paused_frame_and_only_when_off(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, cause: str
) -> None:
    scheduler, _ = await _make(hass, freezer)
    hass.states.async_set("input_boolean.on", "on")
    await scheduler.upsert(
        _rotation(interval_minutes=120, conditions=entity_condition("input_boolean.on"))
    )
    await scheduler.sleep.upsert_plan(_night("22:30", "06:30"))
    events = await _sleep_event_run(hass, freezer, scheduler)
    if cause == "paused":
        await scheduler.pause_frame("F1", None)
    else:
        hass.states.async_set("input_boolean.on", "off")
    await _tick_at(scheduler, freezer, "2026-12-15 06:30:00")
    await hass.async_block_till_done()
    assert events[0].data["skipped"] == 0


async def test_never_running_rotation_not_counted_as_skipped(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(id="r1", interval_minutes=120))
    # Its only window lies inside the night: no minute is left for it.
    night = window(ALL_DAYS, "23:00", "05:00", "A")
    await scheduler.upsert(_rotation(id="r2", interval_minutes=60, **times(night)))
    await scheduler.sleep.upsert_plan(_night())
    assert scheduler.never_runs(scheduler.rotations()[1], "F1")
    events = async_capture_events(hass, EVENT_SLEEP_ENDED)
    await _tick_at(scheduler, freezer, "2026-12-14 20:30:00")
    await _tick_at(scheduler, freezer, "2026-12-14 22:00:00")
    await _tick_at(scheduler, freezer, "2026-12-15 07:00:00")
    await hass.async_block_till_done()
    # r1 alone: slots 22:30, 00:30, 02:30, 04:30, 06:30, and the wake change takes one.
    assert events[0].data["skipped"] == 4


async def test_planned_changes_with_and_without_sleep(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    now = dt_util.now()
    assert scheduler.planned_changes("F1", now, 7, ignore_sleep=True) == 168
    # Monday 12:00 to 21:00, six days of 07:00 to 21:00, Monday 07:00 to 11:00.
    assert scheduler.planned_changes("F1", now, 7) == 10 + 6 * 15 + 5


async def test_planned_per_day_counts_sleep(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=120))
    freezer.move_to("2026-12-14 07:00:00+00:00")
    assert scheduler.planned_per_day("F1") == 12
    await scheduler.sleep.upsert_plan(_night())
    # Wake at 07:00 and every two hours after: 07, 09, 11, 13, 15, 17, 19, 21.
    assert scheduler.planned_per_day("F1") == 8


async def test_manual_send_while_asleep_pauses_until_wake_only(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=60))
    await scheduler.sleep.upsert_plan(_night())
    await _tick_at(scheduler, freezer, "2026-12-14 23:00:00")
    queues["F1"].add_history("manual", PRIORITY_MANUAL)
    await scheduler.tick()
    # A rotation without windows would stay paused for good; the pause ends at the wake.
    assert scheduler._paused["F1"] == _at("2026-12-15 07:00:00")
    await _tick_at(scheduler, freezer, "2026-12-15 07:00:00")
    assert len(queues["F1"].submitted) == 1


async def test_frame_forecast_and_sleep_forecast_use_one_rate(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=120))
    await scheduler.sleep.upsert_plan(_night())
    freezer.move_to("2026-12-14 07:00:00+00:00")
    samples, refreshes = simulate(T0, 8, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=8)
    est = estimate(
        samples,
        days(8),
        refreshes=refreshes,
        planned_refreshes_per_day=scheduler.planned_per_day("F1"),
    )
    # The panel's weekly count over seven is the rate the battery forecast plans with.
    assert est.planned_refreshes_per_day == scheduler.planned_changes("F1", dt_util.now(), 7) / 7


async def test_sleeping_frame_not_schedule_changed(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(interval_minutes=120))
    await scheduler.sleep.upsert_plan(_night())
    freezer.move_to("2026-12-14 07:00:00+00:00")
    # Eight changes a day were observed under a nightly plan: the plan is not a schedule change.
    samples, refreshes = simulate(T0, 8, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=8)
    est = estimate(
        samples,
        days(8),
        refreshes=refreshes,
        planned_refreshes_per_day=scheduler.planned_per_day("F1"),
    )
    assert est.status is Status.ESTIMATE
    assert est.reason is not Reason.SCHEDULE_CHANGED
