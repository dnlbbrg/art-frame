"""Tests for how the scheduler follows a slideshow's repeating time rules."""

from __future__ import annotations

from datetime import date, datetime
import json
from pathlib import Path
from zoneinfo import ZoneInfo

from freezegun.api import FrozenDateTimeFactory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.api.limiter_budget import (
    CALLS_PER_ROTATION,
    changes_upper_bound,
)
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.entity import async_update_rotation
from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.models_schedule import Rotation

from .rule_support import entity_condition
from .test_scheduler import _make, _night, _rotation, _unload_schedulers  # noqa: F401
from .test_services_rotation import (
    GEN2,
    _rotate,
    config_dir,
    devices_mock,
    entry,
    mock_deps,
    panel,
    platforms,
    spy,
)
from .test_source_modes import Library, Stepper, _run_ticks, _shown

# 2026-12-14 is a Monday; every test starts at 12:00 UTC that day (the zone is UTC).
MONDAY = date(2026, 12, 14)
UTC_ZONE = ZoneInfo("UTC")


def _rule(rule_id: str = "r", **fields: object) -> TimeRule:
    fields.setdefault("weekdays", list(range(7)))
    fields.setdefault("start_date", "2026-12-14")
    return TimeRule(id=rule_id, **fields)  # type: ignore[arg-type]


def _at(text: str) -> datetime:
    return datetime.fromisoformat(f"{text}+00:00")


# ------------------------------------------------------------------------------- running


async def test_rotation_changes_only_inside_its_rules(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(
        _rotation(interval_minutes=60, rules=[_rule(weekdays=[0], start="08:00", end="18:00")])
    )
    # Monday 12:00 to 19:00: the changes of 12 to 17 o'clock, none from the end at 18:00.
    await _run_ticks(scheduler, freezer, 8, minutes=60)
    assert len(queues["F1"].submitted) == 6
    freezer.move_to("2026-12-15 12:00:00+00:00")
    await _run_ticks(scheduler, freezer, 3, minutes=60)
    assert len(queues["F1"].submitted) == 6


async def test_rotation_changes_once_at_a_rule_opening_when_the_dwell_is_over(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(
        _rotation(
            interval_minutes=120,
            rules=[_rule(weekdays=[0, 1], start="08:00", end="09:00")],
        )
    )
    freezer.move_to("2026-12-14 08:30:00+00:00")
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    # Tuesday 08:00: the dwell of Monday is long over, the opening changes the picture once.
    freezer.move_to("2026-12-15 07:59:00+00:00")
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 1
    freezer.move_to("2026-12-15 08:00:00+00:00")
    await scheduler.tick()
    freezer.move_to("2026-12-15 08:30:00+00:00")
    await scheduler.tick()
    assert len(queues["F1"].submitted) == 2


async def test_outside_hold_sends_nothing(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, queues = await _make(hass, freezer)
    await scheduler.upsert(
        _rotation(rules=[_rule(weekdays=[1], start="08:00", end="10:00")], outside="hold")
    )
    await _run_ticks(scheduler, freezer, 6, minutes=180)
    assert queues["F1"].submitted == []
    assert scheduler.next_runs() == {"r1": _at("2026-12-15 08:00")}


async def test_outside_source_runs_the_own_source_between_rules(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = Library({"A": ["a1", "a2"], "B": ["b1"]})
    scheduler, queues = await _make(hass, freezer, library=library)
    await scheduler.upsert(
        _rotation(
            interval_minutes=60,
            rules=[_rule(weekdays=[0], start="14:00", end="15:00", album_id="B")],
            outside="source",
        )
    )
    await _run_ticks(scheduler, freezer, 5, minutes=60)
    # 12:00 and 13:00 outside, 14:00 inside the rule, 15:00 and 16:00 outside again.
    shown = _shown(queues["F1"])
    assert [i[0] for i in shown] == ["a", "a", "b", "a", "a"]


async def test_outside_source_without_a_rule_album_is_refused(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    with pytest.raises(ServiceValidationError, match="rule_outside_needs_album"):
        await scheduler.upsert(_rotation(rules=[_rule()], outside="source"))
    # With an album on one rule the same save works.
    await scheduler.upsert(_rotation(rules=[_rule(album_id="A")], outside="source"))


async def test_rule_album_narrows_an_albums_and_a_library_rotation_inside_its_time(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    library = Library({"A": ["a1"], "B": ["b1"], "C": ["c1"]}, library=["l1", "l2"])
    scheduler, queues = await _make(hass, freezer, library=library, devices=("F1", "F2"))
    rule = _rule(weekdays=[0], start="12:00", end="13:00", album_id="C")
    await scheduler.upsert(_rotation(id="own", album_ids=["A", "B"], rules=[rule]))
    await scheduler.upsert(
        _rotation(id="all", target_id="F2", source="library", album_id="", rules=[rule])
    )
    await _run_ticks(scheduler, freezer, 1)
    assert _shown(queues["F1"]) == ["c1"]
    assert _shown(queues["F2"]) == ["c1"]
    # After the hour the library rotation is off (outside hold), nothing else was drawn.
    freezer.move_to("2026-12-14 13:30:00+00:00")
    await scheduler.tick()
    assert (len(queues["F1"].submitted), len(queues["F2"].submitted)) == (1, 1)


async def test_rule_album_on_a_frame_source_is_refused(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer, step=Stepper(), can_step=lambda _d: True)
    with pytest.raises(ServiceValidationError, match="rule_album_source"):
        await scheduler.upsert(_rotation(source="frame", album_id="", rules=[_rule(album_id="A")]))


# ------------------------------------------------------------------------ manual takeover


async def test_manual_takeover_pauses_one_dwell_inside_a_rule_and_with_outside_source(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    rule = _rule(start="08:00", end="18:00", album_id="A")
    await scheduler.upsert(_rotation(interval_minutes=60, rules=[rule]))
    inside = _at("2026-12-14 12:00")
    await scheduler.manual_takeover("F1", inside)
    assert scheduler.paused_until("F1", inside) == _at("2026-12-14 13:00")
    # With the slideshow running outside its rules there is no gap to wait for either.
    await scheduler.upsert(_rotation(interval_minutes=60, rules=[rule], outside="source"))
    outside = _at("2026-12-14 20:00")
    await scheduler.manual_takeover("F1", outside)
    assert scheduler.paused_until("F1", outside) == _at("2026-12-14 21:00")


async def test_manual_takeover_outside_every_rule_pauses_until_the_next_start(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(
        _rotation(interval_minutes=60, rules=[_rule(start="08:00", end="18:00")])
    )
    sent = _at("2026-12-14 20:00")
    await scheduler.manual_takeover("F1", sent)
    assert scheduler.paused_until("F1", sent) == _at("2026-12-15 08:00")


# ------------------------------------------------------------------------------ next run


def _far_rule() -> TimeRule:
    # Every 12 weeks on a Saturday: the next start is 12 weeks away, past the 8 day lookahead.
    return TimeRule(
        id="far", start_date="2027-03-06", repeat="weekly", every=12, weekdays=[5], start="08:00"
    )


async def test_next_run_returns_the_next_rule_start_beyond_the_lookahead(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(rules=[_far_rule()]))
    assert scheduler.next_runs() == {"r1": _at("2027-03-06 08:00")}
    assert scheduler.next_run_for_frame("F1") is not None
    # Rule times inside the lookahead that the sleep covers entirely plan no change at all.
    await scheduler.upsert(_rotation(rules=[_rule(start="08:00", end="10:00")]))
    await scheduler.sleep.upsert_plan(_night(start="07:00", end="12:00"))
    assert scheduler.next_runs() == {}


async def test_next_run_is_none_beyond_the_lookahead_while_an_open_hold_holds_the_frame(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    await scheduler.upsert(_rotation(rules=[_far_rule()]))
    await scheduler.sleep.add_hold(("home", None), None, "switch")
    assert scheduler.next_runs() == {}
    assert scheduler.next_run_for_frame("F1") is None


# ---------------------------------------------------------------------------- never runs


async def test_never_runs_when_sleep_covers_the_next_eight_spans(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    rotation = _rotation(rules=[_rule(start="08:00", end="10:00")])
    await scheduler.upsert(rotation)
    await scheduler.sleep.upsert_plan(_night(start="07:00", end="12:00"))
    assert scheduler.never_runs(rotation, "F1")
    # One minute of a span left awake: it runs.
    await scheduler.sleep.upsert_plan(_night(start="07:00", end="09:59"))
    assert not scheduler.never_runs(rotation, "F1")
    # Only the first span is covered, the ones after it are not.
    tuesday = _night(
        start="07:00", end="12:00", windows=[{"days": [1], "start": "07:00", "end": "12:00"}]
    )
    await scheduler.sleep.upsert_plan(tuesday)
    assert not scheduler.never_runs(rotation, "F1")


async def test_ended_rules_are_not_reported_as_never(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    over = _rule(start_date="2026-11-01", start="08:00", end="10:00", end_date="2026-12-01")
    rotation = _rotation(rules=[over])
    await scheduler.upsert(rotation)
    await scheduler.sleep.upsert_plan(_night(start="00:00", end="00:00"))
    assert not scheduler.never_runs(rotation, "F1")


# ------------------------------------------------------------------------------- budget


async def test_budget_uses_the_busiest_day_not_the_week_average(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    rotation = _rotation(
        interval_minutes=15, rules=[_rule(weekdays=[0], start="08:00", end="20:00")]
    )
    # Monday holds 12 hours of 15 minutes plus the opening; the other days nothing.
    assert changes_upper_bound(rotation, MONDAY, UTC_ZONE) == 48 + 1
    limiter = RequestLimiter(hass, 1000)
    assert limiter.rotation_load([rotation], 1, MONDAY, UTC_ZONE) == 49 * CALLS_PER_ROTATION
    # Over the share of 1000 on its busiest day, although the week average would fit.
    scheduler, _ = await _make(hass, freezer, share=1000)
    with pytest.raises(ServiceValidationError, match="budget_exceeded"):
        await scheduler.upsert(rotation)


async def test_planned_per_day_averages_28_days(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    scheduler, _ = await _make(hass, freezer)
    # One hour every fourth Monday: one change in 28 days, not one in seven.
    rule = _rule(repeat="weekly", every=4, weekdays=[0], start="14:00", end="15:00")
    await scheduler.upsert(_rotation(interval_minutes=60, rules=[rule]))
    assert scheduler.planned_per_day("F1") == pytest.approx(1 / 28)


# ----------------------------------------------------------------------------- interval


@pytest.mark.parametrize(
    ("minutes", "refused"),
    [(14, "interval_too_short"), (15, None), (10080, None), (10081, "interval_too_long")],
)
async def test_interval_range_is_15_minutes_to_7_days(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory, minutes: int, refused: str | None
) -> None:
    scheduler, _ = await _make(hass, freezer)
    if refused:
        with pytest.raises(ServiceValidationError, match=refused):
            await scheduler.upsert(_rotation(interval_minutes=minutes))
    else:
        await scheduler.upsert(_rotation(interval_minutes=minutes))


# ------------------------------------------------------------------ the entry points


async def test_start_rotation_resets_rules_and_keeps_conditions(
    hass: HomeAssistant, entry, spy
) -> None:
    own = Rotation(
        id="own",
        target_type="frame",
        target_id=GEN2,
        album_id="old",
        interval_minutes=60,
        rules=[_rule(album_id="w")],
        outside="source",
        conditions=entity_condition("input_boolean.home"),
        order="shuffle",
        enabled=False,
        replaces_place=True,
    )
    await spy.scheduler.upsert(own)
    await _rotate(hass, entry, interval_minutes=30)
    [stored] = spy.scheduler.upserted
    assert (stored.rules, stored.outside) == ([], "hold")
    assert stored.conditions == entity_condition("input_boolean.home")


async def test_number_entity_builds_a_rotation_without_rules(
    hass: HomeAssistant, entry, spy
) -> None:
    # The number entity of a frame without a slideshow starts one through this call.
    await async_update_rotation(entry.runtime_data, GEN2, interval_minutes=30)
    [created] = spy.scheduler.upserted
    assert (created.rules, created.outside, created.conditions) == ([], "hold", [])
    assert (created.interval_minutes, created.enabled) == (30, False)


# ------------------------------------------------------------------------------ repair

__all__ = ["config_dir", "devices_mock", "entry", "mock_deps", "panel", "platforms", "spy"]

_TRANSLATIONS = Path(__file__).parents[1] / "custom_components" / DOMAIN


@pytest.mark.parametrize(
    ("language", "expected"),
    [
        (
            "en",
            "The sleep times of {frames} cover every time of this slideshow. Shorten a sleep "
            "time or change the slideshow's times under “When?”.",
        ),
        (
            "de",
            "Die Ruhezeiten von {frames} decken jede Zeit dieser Diashow ab. Kürze eine "
            "Ruhezeit oder ändere unter „Wann?“ die Zeiten der Diashow.",
        ),
    ],
)
def test_never_runs_repair_names_the_times_not_windows(language: str, expected: str) -> None:
    raw = json.loads((_TRANSLATIONS / "translations" / f"{language}.json").read_text())
    text = raw["issues"]["rotation_never_runs"]["description"]
    assert text.startswith(expected)
    assert "window" not in text.lower()
    assert "fenster" not in text.lower()
    english = json.loads((_TRANSLATIONS / "strings.json").read_text())
    assert english["issues"]["rotation_never_runs"]["description"].startswith(
        "The sleep times of {frames}"
    )
