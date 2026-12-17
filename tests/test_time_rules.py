"""Tests for the pure time rule engine: occurrences, exceptions, activity, budget, validation.

Every test was seen failing first: the engine function it covers was broken by hand (the step of
the rhythm, the clipping, the skip or add handling, the half open end, the lookup horizon, the
cap or the key order of `problems`), the named assertion failed, and the code was restored.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import date, timedelta
import json
from pathlib import Path
from typing import Any

import pytest

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.time_rules import (
    first_occurrence,
    inert_exceptions,
    nominal_dates,
    prune_exceptions,
    wall_occurrences,
)
from custom_components.artframe_studio.time_rules_zone import (
    active_rules,
    album_rule,
    ended,
    is_active,
    merged_next,
    next_occurrences,
    spans,
)

from .time_rule_support import BERLIN, berlin, day, local, rule

KIM = {
    "repeat": "weekly",
    "every": 2,
    "weekdays": [4],
    "start": "16:00",
    "end": "18:00",
    "end_day": 2,
}
NOW = berlin("2026-12-16 12:00")


def dates(*texts: str) -> list[date]:
    return [day(t) for t in texts]


def walls(r: TimeRule, first: str, last: str, **kw: Any) -> list[tuple[str, str, str]]:
    return [
        (o.start.strftime("%m-%d %H:%M"), o.end.strftime("%m-%d %H:%M"), o.state)
        for o in wall_occurrences(r, day(first), day(last), **kw)
    ]


def test_daily_every_three_days_counts_from_the_start_date() -> None:
    r = rule(repeat="daily", every=3)
    # Dates before the start date have an index too (Python modulo), they only matter for clipping.
    assert nominal_dates(r, day("2026-12-10"), day("2026-12-31")) == dates(
        "2026-12-10", "2026-12-13", "2026-12-16", "2026-12-19", "2026-12-22", "2026-12-25",
        "2026-12-28", "2026-12-31",
    )  # fmt: skip


def test_weekly_every_two_weeks_counts_iso_weeks_from_the_start_week() -> None:
    r = rule(repeat="weekly", every=2, weekdays=[0, 4])  # start Wednesday 2026-12-16, week 0
    assert nominal_dates(r, day("2026-12-14"), day("2027-01-15")) == dates(
        "2026-12-14", "2026-12-18", "2026-12-28", "2027-01-01", "2027-01-11", "2027-01-15"
    )


def test_weekly_start_date_on_a_saturday_keeps_its_week_as_week_zero() -> None:
    r = rule(start_date="2026-12-19", **KIM)
    assert nominal_dates(r, day("2026-12-14"), day("2027-01-20")) == dates(
        "2026-12-18", "2027-01-01", "2027-01-15"
    )


def test_occurrence_begun_before_the_start_date_is_clipped_at_its_midnight() -> None:
    first = wall_occurrences(
        rule(start_date="2026-12-19", **KIM), day("2026-12-14"), day("2026-12-31")
    )
    assert [(o.nominal, o.start.isoformat(), o.end.isoformat(), o.clipped) for o in first] == [
        (day("2026-12-18"), "2026-12-19T00:00:00", "2026-12-20T18:00:00", True)
    ]
    whole = walls(rule(start_date="2026-12-18", **KIM), "2026-12-14", "2026-12-31")
    assert whole == [("12-18 16:00", "12-20 18:00", "on")]


def test_future_start_date_clips_a_night_window_to_its_midnight() -> None:
    r = rule(start_date="2026-12-17", repeat="daily", start="22:00", end="06:00", end_day=1)
    first = next_occurrences(r, NOW, 2, BERLIN)
    assert [local(s) for s in first] == [
        ("2026-12-17 00:00", "2026-12-17 06:00"),
        ("2026-12-17 22:00", "2026-12-18 06:00"),
    ]


def test_occurrence_ending_before_the_start_date_does_not_happen() -> None:
    assert walls(
        rule(start_date="2026-12-20", repeat="daily", end="09:00"), "2026-12-18", "2026-12-21"
    ) == [
        ("12-20 08:00", "12-20 09:00", "on"),
        ("12-21 08:00", "12-21 09:00", "on"),
    ]
    # An occurrence that ends exactly at the cut does not happen either.
    ends_at_cut = rule(
        start_date="2026-12-20", repeat="daily", start="22:00", end="00:00", end_day=1
    )
    assert walls(ends_at_cut, "2026-12-18", "2026-12-19") == []


def test_window_across_midnight_and_across_days() -> None:
    night = rule(repeat="weekly", weekdays=[4], start="22:00", end="02:00", end_day=1)
    assert walls(night, "2026-12-18", "2026-12-18") == [("12-18 22:00", "12-19 02:00", "on")]
    weekend = rule(start_date="2026-12-18", **KIM)
    assert walls(weekend, "2026-12-18", "2026-12-18") == [("12-18 16:00", "12-20 18:00", "on")]


def test_monthly_by_day_and_last_day() -> None:
    by_day = rule(repeat="monthly", month_day=15)
    assert nominal_dates(by_day, day("2026-12-01"), day("2027-02-28")) == dates(
        "2026-12-15", "2027-01-15", "2027-02-15"
    )
    last = rule(repeat="monthly", every=2, month_day=-1, start_date="2027-01-01")
    assert nominal_dates(last, day("2027-01-01"), day("2027-07-31")) == dates(
        "2027-01-31", "2027-03-31", "2027-05-31", "2027-07-31"
    )


def test_monthly_nth_and_last_weekday() -> None:
    first_sunday = rule(repeat="monthly", month_week=1, month_weekday=6, start_date="2027-01-01")
    assert nominal_dates(first_sunday, day("2027-01-01"), day("2027-05-31")) == dates(
        "2027-01-03", "2027-02-07", "2027-03-07", "2027-04-04", "2027-05-02"
    )
    last_friday = rule(repeat="monthly", month_week=-1, month_weekday=4, start_date="2027-01-01")
    assert nominal_dates(last_friday, day("2027-01-01"), day("2027-03-31")) == dates(
        "2027-01-29", "2027-02-26", "2027-03-26"
    )


def test_monthly_last_day_and_last_weekday_in_february_of_a_leap_year() -> None:
    last_day = rule(repeat="monthly", month_day=-1, start_date="2028-01-01")
    assert day("2028-02-29") in nominal_dates(last_day, day("2028-02-01"), day("2028-02-29"))
    last_tuesday = rule(repeat="monthly", month_week=-1, month_weekday=1, start_date="2028-01-01")
    assert nominal_dates(last_tuesday, day("2028-02-01"), day("2028-03-31")) == dates(
        "2028-02-29", "2028-03-28"
    )
    plain = rule(repeat="monthly", month_day=-1, start_date="2027-01-01")
    assert day("2027-02-28") in nominal_dates(plain, day("2027-02-01"), day("2027-02-28"))


def test_monthly_every_n_counts_months_from_the_start_month() -> None:
    r = rule(repeat="monthly", every=5, month_day=10, start_date="2027-02-20")
    # February is month 0 but its 10th is before the start date, so the first one is July.
    assert nominal_dates(r, day("2027-01-01"), day("2028-01-31")) == dates(
        "2027-02-10", "2027-07-10", "2027-12-10"
    )
    assert walls(r, "2027-01-01", "2028-01-31") == [
        ("07-10 08:00", "07-10 20:00", "on"),
        ("12-10 08:00", "12-10 20:00", "on"),
    ]


def test_end_date_limits_starts_and_a_started_occurrence_runs_to_its_end() -> None:
    r = rule(repeat="daily", end_date="2027-08-01", start="22:00", end="06:00", end_day=1)
    assert walls(r, "2027-07-31", "2027-08-03") == [
        ("07-31 22:00", "08-01 06:00", "on"),
        ("08-01 22:00", "08-02 06:00", "on"),
    ]


def test_skip_removes_the_whole_occurrence_and_add_creates_one() -> None:
    r = rule(start_date="2026-12-19", skip=["2027-01-15"], add=["2027-01-22"], **KIM)
    assert walls(r, "2027-01-01", "2027-01-31") == [
        ("01-01 16:00", "01-03 18:00", "on"),
        ("01-22 16:00", "01-24 18:00", "added"),
        ("01-29 16:00", "01-31 18:00", "on"),
    ]
    assert ("01-15 16:00", "01-17 18:00", "skipped") in walls(
        r, "2027-01-01", "2027-01-31", with_skipped=True
    )
    # A skip also removes the clipped first occurrence, with its part after midnight.
    clipped = rule(start_date="2026-12-19", skip=["2026-12-18"], **KIM)
    assert walls(clipped, "2026-12-14", "2026-12-31") == []


def test_add_before_the_start_date_is_a_full_occurrence() -> None:
    r = rule(
        start_date="2027-01-01",
        weekdays=[4],
        start="16:00",
        end="18:00",
        end_day=2,
        add=["2026-12-25"],
    )
    assert walls(r, "2026-12-20", "2027-01-05") == [
        ("12-25 16:00", "12-27 18:00", "added"),
        ("01-01 16:00", "01-03 18:00", "on"),
    ]
    first = first_occurrence(r)
    assert first is not None
    assert (first.start.isoformat(), first.state) == ("2026-12-25T16:00:00", "added")


def test_add_after_the_end_date_and_off_the_rhythm_happens() -> None:
    r = rule(
        start_date="2026-12-01",
        weekdays=[4],
        end_date="2026-12-11",
        add=["2026-12-23", "2027-01-06"],
    )
    assert walls(r, "2026-12-01", "2027-01-10") == [
        ("12-04 08:00", "12-04 20:00", "on"),
        ("12-11 08:00", "12-11 20:00", "on"),
        ("12-23 08:00", "12-23 20:00", "added"),
        ("01-06 08:00", "01-06 20:00", "added"),
    ]


def test_moved_visit_keeps_the_rhythm() -> None:
    r = rule(start_date="2026-12-19", skip=["2027-01-15"], add=["2027-01-22"], **KIM)
    starts = [
        s.start.astimezone(BERLIN).strftime("%m-%d")
        for s in spans([r], berlin("2027-01-01 00:00"), berlin("2027-02-15 00:00"), BERLIN)
    ]
    assert starts == ["01-01", "01-22", "01-29", "02-12"]  # 29 January stays: no shifted rhythm


def test_inert_exceptions_are_kept_and_count_again_when_the_rhythm_returns() -> None:
    every_two = rule(start_date="2026-12-19", skip=["2027-01-08"], add=["2027-01-22"], **KIM)
    # Under every 2 the week of 8 January is not counted (skip has no effect) and 22 January is off
    # the rhythm (the add counts).
    assert inert_exceptions(every_two) == (["2027-01-08"], [])
    every_one = replace(every_two, every=1)
    # Under every 1 both dates are nominal: the skip counts, the add is the same occurrence anyway.
    assert inert_exceptions(every_one) == ([], ["2027-01-22"])
    assert (every_one.skip, every_one.add) == (every_two.skip, every_two.add)  # nothing rewritten
    assert inert_exceptions(replace(every_one, every=2)) == (["2027-01-08"], [])


def test_prune_exceptions_drops_dates_ended_35_days_ago() -> None:
    r = rule(
        start_date="2026-01-01",
        weekdays=[4],
        end_day=2,
        skip=["2026-11-06", "2026-11-09", "2026-11-10", "2026-11-13"],
        add=["2026-11-01", "2026-12-25"],
    )
    pruned = prune_exceptions(r, day("2026-12-17"))
    # The 10 November one ends on the 12th, exactly 35 days back: kept. A day earlier: dropped.
    assert (pruned.skip, pruned.add) == (["2026-11-10", "2026-11-13"], ["2026-12-25"])
    assert pruned.weekdays == r.weekdays


def test_windows_are_half_open() -> None:
    r = rule(repeat="daily", start="08:00", end="09:00")
    assert not is_active(r, berlin("2026-12-17 07:59"), BERLIN)
    assert is_active(r, berlin("2026-12-17 08:00"), BERLIN)
    assert is_active(r, berlin("2026-12-17 08:59"), BERLIN)
    assert not is_active(r, berlin("2026-12-17 09:00"), BERLIN)


def example_one() -> list[TimeRule]:
    kim = rule("kim", "2026-12-19", **KIM)
    wed = rule("wed", "2026-12-16", weekdays=[2], start="14:00", end="18:00")
    return [kim, wed]


def test_next_occurrences_returns_the_running_one_first() -> None:
    kim, wed = example_one()
    assert [local(s) for s in next_occurrences(wed, berlin("2026-12-16 15:00"), 2, BERLIN)] == [
        ("2026-12-16 14:00", "2026-12-16 18:00"),
        ("2026-12-23 14:00", "2026-12-23 18:00"),
    ]
    assert [(s.rule_id, *local(s)) for s in merged_next([kim, wed], NOW, 5, BERLIN)] == [
        ("wed", "2026-12-16 14:00", "2026-12-16 18:00"),
        ("kim", "2026-12-19 00:00", "2026-12-20 18:00"),
        ("wed", "2026-12-23 14:00", "2026-12-23 18:00"),
        ("wed", "2026-12-30 14:00", "2026-12-30 18:00"),
        ("kim", "2027-01-01 16:00", "2027-01-03 18:00"),
    ]


def test_a_week_long_occurrence_is_running_on_its_last_day() -> None:
    kim, _ = example_one()
    sunday = berlin("2027-01-03 12:00")  # two days after the start of Friday to Sunday
    assert is_active(kim, sunday, BERLIN)
    assert [local(s) for s in next_occurrences(kim, sunday, 1, BERLIN)] == [
        ("2027-01-01 16:00", "2027-01-03 18:00")
    ]
    week = rule(
        start_date="2026-12-14", every=2, weekdays=[0], start="00:00", end="00:00", end_day=7
    )
    last_day = berlin("2026-12-20 23:59")  # six days into the week from Monday to Monday
    assert is_active(week, last_day, BERLIN)
    assert [local(s) for s in next_occurrences(week, last_day, 1, BERLIN)] == [
        ("2026-12-14 00:00", "2026-12-21 00:00")
    ]


def test_next_occurrences_finds_a_start_500_days_ahead() -> None:
    far = NOW.date() + timedelta(days=500)
    r = rule(start_date=far.isoformat(), repeat="daily", every=7)
    first = next_occurrences(r, NOW, 1, BERLIN)[0]
    assert first.start.astimezone(BERLIN).date() == far  # no horizon: the walk reaches it
    # Every start date a year or more ahead and a skipped first date are found as well.
    skipped = replace(r, skip=[far.isoformat()])
    assert next_occurrences(skipped, NOW, 1, BERLIN)[0].nominal == far + timedelta(days=7)


def test_overlapping_rules_are_a_union_and_the_first_rule_with_an_album_decides() -> None:
    kim, wed = example_one()
    kim = replace(kim, album_id="album-kim", add=["2026-12-23"])  # a Wednesday inside Kim's window
    at = berlin("2026-12-23 16:30")
    assert active_rules([wed, kim], at, BERLIN) == [wed, kim]
    assert album_rule([wed, kim], at, BERLIN) == kim
    assert album_rule([kim, wed], at, BERLIN) == kim  # whatever the order of the cards
    assert album_rule([wed, replace(kim, album_id="")], at, BERLIN) is None
    assert album_rule([kim, wed], berlin("2026-12-24 12:00"), BERLIN) == kim
    assert album_rule([kim, wed], berlin("2026-12-30 12:00"), BERLIN) is None  # nothing runs


def test_touching_rules_switch_album_at_the_minute() -> None:
    a = rule("a", repeat="daily", start="08:00", end="18:00", album_id="x")
    b = rule("b", repeat="daily", start="18:00", end="20:00", album_id="y")

    def pick(text: str) -> TimeRule | None:
        return album_rule([a, b], berlin(text), BERLIN)

    assert pick("2026-12-17 17:59") == a
    assert pick("2026-12-17 18:00") == b
    assert all(pick(f"2026-12-17 {m // 60:02d}:{m % 60:02d}") for m in range(8 * 60, 20 * 60))
    assert pick("2026-12-17 20:00") is None


def test_ended_with_an_add_date_later_today_is_not_ended() -> None:
    r = rule(
        start_date="2026-11-01", weekdays=[4], end_date="2026-12-04", start="14:00", end="18:00",
        add=["2026-12-16"],
    )  # fmt: skip
    assert not ended([r], berlin("2026-12-16 12:00"), BERLIN)
    assert is_active(r, berlin("2026-12-16 14:00"), BERLIN)
    assert not ended([r], berlin("2026-12-16 17:59"), BERLIN)
    assert ended([r], berlin("2026-12-16 18:00"), BERLIN)
    assert not ended([], NOW, BERLIN)
    assert not ended([replace(r, end_date=None)], berlin("2027-06-01 00:00"), BERLIN)


def test_ended_right_after_the_last_occurrence_before_the_end_date() -> None:
    r = rule(
        start_date="2026-12-01", weekdays=[4], end_date="2026-12-19", start="18:00", end="22:00"
    )
    assert not ended([r], berlin("2026-12-18 21:59"), BERLIN)
    assert ended([r], berlin("2026-12-18 22:00"), BERLIN)  # not only from Sunday
    assert ended([r], berlin("2026-12-20 12:00"), BERLIN)


def test_every_remaining_occurrence_skipped_is_ended() -> None:
    r = rule(
        start_date="2026-11-27",
        weekdays=[4],
        end_date="2026-12-25",
        skip=["2026-12-18", "2026-12-25"],
    )
    assert ended([r], berlin("2026-12-17 12:00"), BERLIN)
    assert not ended([replace(r, skip=["2026-12-18"])], berlin("2026-12-17 12:00"), BERLIN)


VECTORS = json.loads((Path(__file__).parent / "fixtures" / "time_rule_vectors.json").read_text())[
    "cases"
]


@pytest.mark.parametrize("case", VECTORS, ids=lambda c: c["name"])
def test_shared_vectors_match(case: dict[str, Any]) -> None:
    r = TimeRule.from_dict(case["rule"])
    fmt = "%Y-%m-%dT%H:%M"

    def entry(o: Any) -> dict[str, Any]:
        return {
            "nominal": o.nominal.isoformat(),
            "start": o.start.strftime(fmt),
            "end": o.end.strftime(fmt),
            "state": o.state,
            "clipped": o.clipped,
        }

    found = wall_occurrences(r, day(case["first"]), day(case["last"]), with_skipped=True)
    assert [entry(o) for o in found] == case["occurrences"]
    assert dict(zip(("skip", "add"), inert_exceptions(r), strict=True)) == case["inert"]
    first = first_occurrence(r)
    assert (entry(first) if first else None) == case["first_occurrence"]
