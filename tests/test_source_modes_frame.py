"""Tests for the frame source, failed steps, wake changes and the cost of a change."""

from __future__ import annotations

from dataclasses import replace
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError

from custom_components.artframe_studio.api.errors import ApiBudgetError
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.api.limiter_budget import (
    CALLS_PER_ROTATION,
    CALLS_PER_STEP,
    allowed_minutes_per_day,
    calls_per_change,
)
from custom_components.artframe_studio.models import Delivery, Rotation, normalized

from .test_scheduler import (
    ALL_DAYS,
    _make,
    _night,
    _rotation,
)
from .test_source_modes import (  # noqa: F401
    MINUTE,
    Library,
    Stepper,
    _idle,
    _in_flight,
    _run_ticks,
    _unload_schedulers,
)

# --------------------------------------------------------------------- the frame's own pictures


async def test_frame_source_steps_with_next_and_never_uploads(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    scheduler, queues = await _make(
        hass, freezer, step=step, can_step=lambda _d: True, album_count=lambda _d: 7
    )
    await scheduler.upsert(_rotation(source="frame", order="sequential", album_id=""))
    await _run_ticks(scheduler, freezer, 3)
    assert step.calls == ["F1", "F1", "F1"]
    assert queues["F1"].submitted == []


async def test_frame_source_waits_while_a_delivery_is_in_flight(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    scheduler, queues = await _make(hass, freezer, step=step, can_step=lambda _d: True)
    await scheduler.upsert(_rotation(source="frame", order="sequential", album_id=""))
    _in_flight(queues["F1"])
    await scheduler.tick()
    assert step.calls == []
    # The skipped step records no run: the next tick steps once the delivery is over.
    _idle(queues["F1"])
    freezer.tick(MINUTE)
    await scheduler.tick()
    assert step.calls == ["F1"]


async def test_frame_source_needs_two_known_pictures(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    count = [1]
    scheduler, _ = await _make(
        hass, freezer, step=step, can_step=lambda _d: True, album_count=lambda _d: count[0]
    )
    await scheduler.upsert(_rotation(source="frame", order="sequential", album_id=""))
    await scheduler.tick()
    assert step.calls == []
    # An unknown count (no app account) still steps.
    count[0] = None  # type: ignore[call-overload]
    freezer.tick(MINUTE)
    await scheduler.tick()
    assert step.calls == ["F1"]


async def test_frame_source_skips_a_frame_without_next_previous(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    scheduler, queues = await _make(hass, freezer, step=step, can_step=lambda _d: False)
    await scheduler.upsert(_rotation(source="frame", order="sequential", album_id=""))
    await scheduler.tick()
    assert step.calls == []
    assert queues["F1"].submitted == []


async def test_failed_step_counts_as_a_run(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    step.error = ApiBudgetError("budget")
    scheduler, _ = await _make(hass, freezer, step=step, can_step=lambda _d: True)
    await scheduler.upsert(_rotation(source="frame", order="sequential", album_id=""))
    await scheduler.tick()
    freezer.tick(MINUTE)
    await scheduler.tick()
    assert step.calls == ["F1"]


async def test_budget_error_on_submit_counts_as_a_run(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer, library=Library({"A": ["i1"], "B": ["i2"]}))

    async def refuse(*_a: Any, **_k: Any) -> Delivery:
        attempts.append(1)
        raise ServiceValidationError("over the budget")

    attempts: list[int] = []
    queues["F1"].submit = refuse  # type: ignore[method-assign]
    await scheduler.upsert(_rotation(album_ids=["A", "B"]))
    await scheduler.tick()
    freezer.tick(MINUTE)
    await scheduler.tick()
    assert len(attempts) == 1


async def test_wake_change_applies_to_a_step_too(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    step = Stepper()
    scheduler, queues = await _make(
        hass, freezer, library=Library({"A": ["i1"]}), step=step, can_step=lambda _d: True
    )
    await scheduler.sleep.upsert_plan(_night())
    await scheduler.upsert(_rotation(id="a-step", source="frame", order="sequential", album_id=""))
    await scheduler.upsert(_rotation(id="b-upload", album_id="A"))
    freezer.move_to("2026-12-14 21:50:00+00:00")
    await scheduler.tick()
    freezer.move_to("2026-12-14 22:30:00+00:00")
    await scheduler.tick()
    freezer.move_to("2026-12-15 07:00:00+00:00")
    before = (len(step.calls), len(queues["F1"].submitted))
    await scheduler.tick()
    sent = (len(step.calls) - before[0]) + (len(queues["F1"].submitted) - before[1])
    # Two rotations are due at wake, one change goes out.
    assert sent == 1


# ----------------------------------------------------------------------- cost and estimate


def test_rotation_load_static_zero_frame_two_windows_counted() -> None:
    limiter = RequestLimiter
    base = _rotation(interval_minutes=60)
    assert limiter.rotation_load([replace(base, mode="static")], 1) == 0
    assert limiter.rotation_load([replace(base, enabled=False)], 1) == 0
    assert limiter.rotation_load([base], 1) == 24 * CALLS_PER_ROTATION
    assert limiter.rotation_load([replace(base, source="frame")], 2) == 24 * CALLS_PER_STEP * 2
    daily = [{"days": ALL_DAYS, "start": "07:00", "end": "21:00", "album_id": ""}]
    # 14 hours at 60 minutes: 14 slots plus the change at the opening, not 24.
    assert limiter.rotation_load([replace(base, windows=daily)], 1) == 15 * CALLS_PER_ROTATION
    two = [*daily, {"days": [5, 6], "start": "22:00", "end": "02:00", "album_id": ""}]
    assert allowed_minutes_per_day(two) == (7 * 840 + 2 * 240) / 7
    assert calls_per_change(replace(base, source="frame")) == CALLS_PER_STEP
    assert allowed_minutes_per_day([]) == 1440


async def test_changes_per_day_counts_windows_sleep_and_dwell(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    free = _rotation(interval_minutes=60)
    # One run of seven days: one change at the start, then one per hour.
    assert scheduler.changes_per_day(free, "F1") == (1 + (7 * 1440 - 1) // 60) / 7
    daily = [{"days": ALL_DAYS, "start": "07:00", "end": "21:00", "album_id": ""}]
    windowed = replace(free, windows=daily)
    assert scheduler.changes_per_day(windowed, "F1") == 14.0
    # The dwell holds a faster interval back to 15 minutes.
    assert scheduler.changes_per_day(windowed, "F1", 5) == scheduler.changes_per_day(
        windowed, "F1", 15
    )
    # A nightly sleep cuts the day into one run of 15 hours.
    await scheduler.sleep.upsert_plan(_night(start="22:00", end="07:00"))
    assert scheduler.changes_per_day(free, "F1") == 15.0
    assert scheduler.changes_per_day(free, "F1", 1440) == 1.0


def test_normalized_makes_the_album_fields_consistent() -> None:
    legacy = normalized(_rotation(album_id="A"))
    assert legacy.album_ids == ["A"]
    listed = normalized(_rotation(album_id="", album_ids=["B", "A", "B"]))
    assert (listed.album_id, listed.album_ids) == ("B", ["B", "A"])
    library = normalized(_rotation(source="library", album_id="A", album_ids=["A"]))
    assert (library.album_id, library.album_ids) == ("", [])
    wall = normalized(_rotation(target_type="place", target_id="P", replaces_place=True))
    assert wall.replaces_place is False
    assert normalized(_rotation(replaces_place=True)).replaces_place is True
    assert Rotation.from_dict(_rotation(mode="static").to_dict()).runs is False


async def test_rotation_for_frame_prefers_the_own_setting(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(id="legacy"))
    await scheduler.upsert(_rotation(id="own", replaces_place=True))
    found = scheduler.rotation_for_frame("F1")
    assert found is not None
    assert found.id == "own"
    assert scheduler.rotation_for_frame("F9") is None
