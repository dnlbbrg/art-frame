"""Tests for the request budget numbers of the time rule engine: day load and the busiest day.

Seen failing first: the opening count, the union of overlapping spans, the 1440 minute cap and the
budget range (the 400 days past the latest start date) were each broken by hand.
"""

from __future__ import annotations

from datetime import timedelta

from custom_components.artframe_studio.time_rules_zone import busiest_day, day_load

from .time_rule_support import BERLIN, berlin, day, rule

KIM = {
    "repeat": "weekly",
    "every": 2,
    "weekdays": [4],
    "start": "16:00",
    "end": "18:00",
    "end_day": 2,
}
NOW = berlin("2026-12-16 12:00")


def test_day_load_counts_minutes_and_openings_of_the_busiest_day() -> None:
    kim = rule("kim", "2026-12-19", **KIM)
    assert day_load([kim], day("2026-12-19"), BERLIN) == (1440, 1)  # clipped start at 00:00 counts
    assert day_load([kim], day("2026-12-20"), BERLIN) == (18 * 60, 0)
    assert day_load([kim], day("2026-12-21"), BERLIN) == (0, 0)
    a = rule("a", repeat="daily", start="14:00", end="18:00")
    b = rule("b", repeat="daily", start="16:00", end="20:00")
    assert day_load([a, b], day("2026-12-23"), BERLIN) == (6 * 60, 2)  # a union, two openings


def test_busiest_day_finds_a_rare_rhythm_beyond_two_months() -> None:
    saturday = NOW.date() + timedelta(days=70)
    saturday += timedelta(days=(5 - saturday.weekday()) % 7)
    r = rule(
        start_date=saturday.isoformat(),
        every=12,
        weekdays=[5],
        start="00:00",
        end="00:00",
        end_day=1,
    )
    # 96 changes in 24 hours at 15 minutes plus the one opening at 00:00.
    assert busiest_day([r], 15, "hold", NOW.date(), BERLIN) == (saturday, 97)
    assert busiest_day([r], 60, "hold", NOW.date(), BERLIN) == (saturday, 25)
    assert busiest_day([], 15, "hold", NOW.date(), BERLIN) == (NOW.date(), 96)
    assert busiest_day([r], 15, "source", NOW.date(), BERLIN) == (saturday, 97)  # every day is full


def test_busiest_day_finds_monthly_every_12_and_a_start_date_a_year_ahead() -> None:
    start = NOW.date() + timedelta(days=365)  # 2027-12-16
    r = rule(
        start_date=start.isoformat(),
        repeat="monthly",
        every=12,
        month_day=20,
        start="00:00",
        end="00:00",
        end_day=1,
    )
    assert busiest_day([r], 15, "hold", NOW.date(), BERLIN) == (day("2027-12-20"), 97)
    w = rule(start_date=start.isoformat(), every=52, weekdays=[0], start="08:00", end="20:00")
    # Week 0 is the week of 13 December 2027, its Monday is before the start date and does not run.
    assert busiest_day([w], 60, "hold", NOW.date(), BERLIN) == (day("2028-12-11"), 13)
