"""Tests for the order of occurrences when a clipped occurrence meets an add date before the start.

Every test was seen failing first: with the engine ordering by nominal date again (the merge of the
nominal dates and the add dates in `_iter_spans`, the nominal comparison in `first_occurrence`),
the named assertion failed, and the code was restored.
"""

from __future__ import annotations

from datetime import timedelta
import random

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.time_rules import first_occurrence
from custom_components.artframe_studio.time_rules_zone import (
    is_active,
    merged_next,
    next_occurrences,
    next_span,
    next_start,
    spans,
)

from .time_rule_support import BERLIN, berlin, day, local, rule

NOW = berlin("2027-01-06 12:00")


def clipped_with_early_add() -> TimeRule:
    # The nominal 2027-01-07 starts before the start date and is clipped to 2027-01-10 00:00; the
    # added 2027-01-09 starts earlier although its date is later than the nominal one.
    return rule(
        start_date="2027-01-10",
        repeat="daily",
        every=3,
        end_day=3,
        add=["2027-01-09"],
    )


def test_an_add_date_before_the_start_date_comes_before_the_clipped_occurrence() -> None:
    r = clipped_with_early_add()
    assert [local(s) for s in next_occurrences(r, NOW, 3, BERLIN)] == [
        ("2027-01-09 08:00", "2027-01-12 20:00"),
        ("2027-01-10 00:00", "2027-01-10 20:00"),
        ("2027-01-10 08:00", "2027-01-13 20:00"),
    ]
    assert local(next_span(r, NOW, BERLIN)) == ("2027-01-09 08:00", "2027-01-12 20:00")  # type: ignore[arg-type]


def test_next_start_and_the_merge_of_rules_use_the_early_add_date() -> None:
    r = clipped_with_early_add()
    assert next_start([r], NOW, BERLIN) == berlin("2027-01-09 08:00")
    assert is_active(r, berlin("2027-01-09 09:00"), BERLIN)
    other = rule("o", "2027-01-08", repeat="daily", end_day=0, start="06:00", end="07:00")
    assert [(s.rule_id, local(s)[0]) for s in merged_next([r, other], NOW, 3, BERLIN)] == [
        ("o", "2027-01-08 06:00"),
        ("o", "2027-01-09 06:00"),
        ("r", "2027-01-09 08:00"),
    ]


def test_the_first_occurrence_is_the_earliest_start_not_the_earliest_nominal_date() -> None:
    first = first_occurrence(clipped_with_early_add())
    assert first is not None
    assert (first.nominal, first.state, first.start) == (
        day("2027-01-09"),
        "added",
        berlin("2027-01-09 08:00").replace(tzinfo=None),
    )
    # An add date after the clipped start keeps the rhythm's occurrence first.
    rhythm = rule(start_date="2027-01-10", repeat="daily", every=3, end_day=3, add=["2027-01-11"])
    kept = first_occurrence(rhythm)
    assert kept is not None and kept.state == "on" and kept.clipped


def test_next_occurrences_agree_with_the_spans_of_two_months_for_random_rules() -> None:
    rng = random.Random(7)
    for _ in range(300):
        r = rule(
            start_date=(day("2027-01-10") + timedelta(days=rng.randrange(0, 6))).isoformat(),
            repeat="daily",
            every=rng.randrange(1, 6),
            end_day=rng.randrange(0, 5),
            add=sorted(
                {
                    (day("2027-01-01") + timedelta(days=rng.randrange(0, 14))).isoformat()
                    for _ in range(rng.randrange(0, 4))
                }
            ),
        )
        now = berlin("2027-01-06 12:00") + timedelta(hours=rng.randrange(0, 24 * 10))
        horizon = now + timedelta(days=60)
        oracle = [s for s in spans([r], now, horizon, BERLIN) if s.end > now][:4]
        assert next_occurrences(r, now, 4, BERLIN)[: len(oracle)] == oracle, r
        starts = [s.start for s in spans([r], now, horizon, BERLIN) if s.start > now]
        assert next_start([r], now, BERLIN) == starts[0], r
