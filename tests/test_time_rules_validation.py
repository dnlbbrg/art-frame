"""Tests for the validation of a time rule: the error keys of `problems` and the exact "never".

Seen failing first: the key order, the length checks, the one year limit and the walk that decides
`rule_never` were each broken by hand and the named case failed.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import date, timedelta
from typing import Any

import pytest

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.time_rules import first_occurrence, nominal_dates, problems

from .time_rule_support import berlin, day, rule

KIM = {
    "repeat": "weekly",
    "every": 2,
    "weekdays": [4],
    "start": "16:00",
    "end": "18:00",
    "end_day": 2,
}
NOW = berlin("2026-12-16 12:00")


def test_time_rule_round_trips_and_has_a_hashable_key() -> None:
    r = rule(start_date="2026-12-19", skip=["2027-01-15"], add=["2027-01-22"], album_id="a", **KIM)
    assert TimeRule.from_dict(r.to_dict()) == r
    assert hash(r.key()) == hash(replace(r).key())
    assert hash(r.key()) != hash(replace(r, skip=[]).key())


FAR = (NOW.date() + timedelta(days=366)).isoformat()
SKIPS = [(date(2027, 1, 1) + timedelta(days=n)).isoformat() for n in range(101)]
PROBLEMS: list[tuple[str, dict[str, Any]]] = [
    ("rule_invalid", {"weekdays": [4], "skip": ["2026-12-20"], "add": ["2026-12-20"]}),
    ("rule_invalid", {"repeat": "daily", "every": 400}),
    ("rule_invalid", {"repeat": "monthly", "month_day": 29}),
    ("rule_invalid", {"repeat": "monthly"}),
    ("rule_invalid", {"start": "25:00"}),
    ("rule_no_days", {"repeat": "weekly", "weekdays": []}),
    ("rule_empty", {"repeat": "daily", "start": "08:00", "end": "08:00"}),
    ("rule_ends_before_start", {"repeat": "daily", "start": "22:00", "end": "06:00", "end_day": 0}),
    ("rule_too_long", {"repeat": "daily", "start": "08:00", "end": "09:00", "end_day": 7}),
    ("rule_dates", {"repeat": "daily", "end_date": "2026-12-15"}),
    ("rule_far", {"repeat": "daily", "start_date": FAR}),
    ("rule_far", {"repeat": "daily", "add": [FAR]}),
    ("rule_never", {"weekdays": [4], "start_date": "2026-12-19", "end_date": "2026-12-20"}),
    ("rule_exceptions", {"repeat": "daily", "skip": SKIPS}),
    ("rule_exceptions", {"repeat": "daily", "add": SKIPS}),
]


@pytest.mark.parametrize(("key", "fields"), PROBLEMS, ids=lambda v: v if isinstance(v, str) else "")
def test_problems_report_each_validation_key(key: str, fields: dict[str, Any]) -> None:
    assert problems(rule(**fields), NOW.date()) == [key]


def test_problems_report_in_the_order_of_the_error_table() -> None:
    both = rule(repeat="daily", start="08:00", end="08:00", end_date="2026-12-15")
    assert problems(both) == ["rule_empty", "rule_dates"]
    everything = rule(
        repeat="weekly",
        skip=SKIPS,
        add=[SKIPS[0], FAR],
        start="09:00",
        end="08:00",
        end_date="2026-12-01",
    )
    assert problems(everything, NOW.date()) == [
        "rule_invalid",
        "rule_no_days",
        "rule_ends_before_start",
        "rule_dates",
        "rule_far",
        "rule_exceptions",
    ]
    assert problems(rule(**KIM), NOW.date()) == []
    assert problems(rule(start_date=FAR, repeat="daily")) == []  # rule_far needs `today`


def test_rule_never_is_exact() -> None:
    no_start_before_end = rule(weekdays=[4], start_date="2026-12-19", end_date="2026-12-20")
    assert "rule_never" in problems(no_start_before_end)
    # 100 skipped dates cannot hide a rule without an end date: the 101st nominal date happens.
    hundred = rule(repeat="daily", skip=SKIPS[:100], start_date="2027-01-01")
    assert problems(hundred) == []
    assert first_occurrence(hundred) is not None
    assert first_occurrence(hundred).nominal == day("2027-04-11")  # type: ignore[union-attr]
    # Every occurrence before the end date skipped: never, unless an add date rescues it.
    skipped = rule(
        start_date="2026-12-01",
        weekdays=[4],
        end_date="2026-12-12",
        skip=["2026-12-04", "2026-12-11"],
    )
    assert problems(skipped) == ["rule_never"]
    assert problems(replace(skipped, add=["2026-12-20"])) == []
    # A start date 365 days ahead is a rule that has not begun, not a rule that never comes.
    assert (
        problems(
            rule(repeat="daily", start_date=(NOW.date() + timedelta(days=365)).isoformat()),
            NOW.date(),
        )
        == []
    )


def test_a_month_day_that_some_months_lack_yields_nothing_instead_of_looping() -> None:
    # Seen hanging with days up to 31 allowed: every twelfth month from February has no 31st.
    bad = rule(start_date="2027-02-01", repeat="monthly", every=12, month_day=31)
    assert nominal_dates(bad, date(2027, 1, 1), date(2028, 1, 1)) == []
