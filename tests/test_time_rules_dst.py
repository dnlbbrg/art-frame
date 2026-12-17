"""Tests for the time rule engine around the 2027 switch weekends (Europe/Berlin).

Seen failing first: the fold of the start and the end, the gap rule of `resolve`, the day bounds
and the 1440 minute cap in the budget were each broken by hand and the named test failed.
"""

from __future__ import annotations

from datetime import timedelta
from itertools import pairwise
from zoneinfo import ZoneInfo

from custom_components.artframe_studio.time_rules_zone import (
    busiest_day,
    day_load,
    is_active,
    next_occurrences,
    spans,
)

from .time_rule_support import BERLIN, berlin, day, local, rule, utc

NIGHT = {"repeat": "daily", "start": "22:00", "end": "06:00", "end_day": 1}
ALL_DAY = {"repeat": "daily", "start": "00:00", "end": "00:00", "end_day": 1}


def test_window_over_the_spring_switch_night_lasts_seven_hours() -> None:
    (only,) = spans([rule(**NIGHT)], utc("2027-03-27 12:00"), utc("2027-03-28 12:00"), BERLIN)
    assert (only.start, only.end) == (utc("2027-03-27 21:00"), utc("2027-03-28 04:00"))
    assert only.end - only.start == timedelta(hours=7)


def test_window_over_the_autumn_switch_night_lasts_nine_hours() -> None:
    (only,) = spans([rule(**NIGHT)], utc("2027-10-30 12:00"), utc("2027-10-31 12:00"), BERLIN)
    assert (only.start, only.end) == (utc("2027-10-30 20:00"), utc("2027-10-31 05:00"))
    assert only.end - only.start == timedelta(hours=9)


def test_start_in_the_spring_gap_moves_to_three() -> None:
    r = rule(repeat="daily", start="02:30", end="04:00")
    (only,) = spans([r], utc("2027-03-28 00:00"), utc("2027-03-28 12:00"), BERLIN)
    assert local(only) == ("2027-03-28 03:00", "2027-03-28 04:00")
    assert not is_active(r, utc("2027-03-28 00:59"), BERLIN)
    assert is_active(
        r, utc("2027-03-28 01:00"), BERLIN
    )  # 03:00 local, the first instant after the gap


def test_end_in_the_spring_gap_moves_to_three() -> None:
    r = rule(repeat="daily", start="01:00", end="02:30")
    (only,) = spans([r], utc("2027-03-28 00:00"), utc("2027-03-28 12:00"), BERLIN)
    assert (only.start, only.end) == (utc("2027-03-28 00:00"), utc("2027-03-28 01:00"))


def test_window_inside_the_spring_gap_has_no_span() -> None:
    r = rule(repeat="daily", start="02:10", end="02:50")
    found = [local(s) for s in spans([r], utc("2027-03-27 00:00"), utc("2027-03-30 00:00"), BERLIN)]
    assert found == [
        ("2027-03-27 02:10", "2027-03-27 02:50"),
        ("2027-03-29 02:10", "2027-03-29 02:50"),
    ]


def test_start_in_the_autumn_overlap_uses_the_first_instance() -> None:
    r = rule(repeat="daily", start="02:30", end="04:00")
    (only,) = spans([r], utc("2027-10-31 00:00"), utc("2027-10-31 12:00"), BERLIN)
    assert (only.start, only.end) == (utc("2027-10-31 00:30"), utc("2027-10-31 03:00"))
    # The price: the repeated minutes 02:00 to 02:29 winter time (01:00Z to 01:29Z) are inside.
    assert is_active(r, utc("2027-10-31 01:10"), BERLIN)


def test_end_in_the_autumn_overlap_uses_the_second_instance() -> None:
    r = rule(**{**NIGHT, "end": "02:30"})
    (only,) = spans([r], utc("2027-10-30 21:00"), utc("2027-10-31 12:00"), BERLIN)
    assert (only.start, only.end) == (utc("2027-10-30 20:00"), utc("2027-10-31 01:30"))
    assert is_active(r, utc("2027-10-31 01:15"), BERLIN)  # 02:15 on the second pass
    assert not is_active(r, utc("2027-10-31 01:30"), BERLIN)  # 02:30 winter time


def test_day_load_on_the_23_and_25_hour_days() -> None:
    r = rule(**ALL_DAY)
    assert day_load([r], day("2027-03-28"), BERLIN) == (1380, 1)
    assert day_load([r], day("2027-10-31"), BERLIN) == (1500, 1)
    assert day_load([r], day("2027-10-30"), BERLIN) == (1440, 1)
    # Consecutive days tile: no gap and no overlap, so every instant is in exactly one day.
    found = spans([r], berlin("2027-03-26 12:00"), berlin("2027-03-30 12:00"), BERLIN)
    assert all(a.end == b.start for a, b in pairwise(found))
    assert (
        sum(day_load([r], day(d), BERLIN)[0] for d in ("2027-03-27", "2027-03-28")) == 1440 + 1380
    )


def test_busiest_day_caps_the_25_hour_day_at_a_normal_day() -> None:
    only_that_day = rule(start_date="2027-10-31", end_date="2027-10-31", **ALL_DAY)
    # 96 changes in a normal day plus one opening; 1500 real minutes must not read 100 plus one.
    assert busiest_day([only_that_day], 15, "hold", day("2027-10-30"), BERLIN) == (
        day("2027-10-31"),
        97,
    )
    assert busiest_day([only_that_day], 15, "source", day("2027-10-30"), BERLIN) == (
        day("2027-10-31"),
        97,
    )


def test_zone_is_a_parameter_and_part_of_the_cache_key() -> None:
    r = rule(repeat="daily", start="08:00", end="09:00")
    tokyo = ZoneInfo("Asia/Tokyo")
    now = utc("2027-01-10 07:30")
    berlin_first = next_occurrences(r, now, 1, BERLIN)[0]
    tokyo_first = next_occurrences(r, now, 1, tokyo)[0]
    assert (berlin_first.start, berlin_first.end) == (
        utc("2027-01-10 07:00"),
        utc("2027-01-10 08:00"),
    )
    assert (tokyo_first.start, tokyo_first.end) == (
        utc("2027-01-10 23:00"),
        utc("2027-01-11 00:00"),
    )
    # The same rule and local date again in the first zone: no answer of the other zone comes back.
    assert next_occurrences(r, now, 1, BERLIN)[0] == berlin_first
    assert next_occurrences(r, now, 1, tokyo)[0] == tokyo_first
    # The load of a local day follows the zone too: midnight in Tokyo is 15:00Z the day before.
    only = rule(
        repeat="daily", start_date="2027-01-10", end_date="2027-01-10", start="00:00", end="01:00"
    )
    assert day_load([only], day("2027-01-10"), tokyo) == (60, 1)
    assert [
        local(s, tokyo)
        for s in spans([only], utc("2027-01-09 00:00"), utc("2027-01-11 00:00"), tokyo)
    ] == [("2027-01-10 00:00", "2027-01-10 01:00")]
    assert day_load([only], day("2027-01-09"), tokyo) == (0, 0)
