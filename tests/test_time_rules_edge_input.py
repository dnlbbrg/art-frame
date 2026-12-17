"""Tests for the engine on edge input: windows that never open and dates at the calendar's ends.

Seen failing first: with the window check of `_iterable` removed `iter_nominal` stepped on and the
first two cases got dates; with the year bound of `_iso_date` removed the last three cases raised
OverflowError instead of the refusal.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.rules_preview import rules_preview
from custom_components.artframe_studio.storage_rotations import incoming_rotation
from custom_components.artframe_studio.time_rules import iter_nominal
from custom_components.artframe_studio.time_rules_zone import ended, next_span, next_start

from .time_rule_support import BERLIN, berlin, day, rule

NOW = berlin("2026-12-16 12:00")
EMPTY = [
    {"start": "08:00", "end": "08:00", "end_day": 0},  # a legacy window with equal times
    {"start": "22:00", "end": "06:00", "end_day": 0},  # a draft that ends before it starts
]


@pytest.mark.parametrize("window", EMPTY, ids=["equal_times", "ends_before_start"])
def test_a_rule_without_an_opening_window_has_no_dates_and_no_next_span(
    window: dict[str, Any],
) -> None:
    never = rule(start_date="2026-01-05", repeat="daily", **window)
    assert next(iter_nominal(never, day("2026-12-16")), None) is None
    assert next_span(never, NOW, BERLIN) is None
    assert next_start([never], NOW, BERLIN) is None
    assert ended([never], NOW, BERLIN) is True


def test_a_rule_that_opens_still_steps_its_rhythm() -> None:
    opens = rule(start_date="2026-01-05", repeat="daily", start="08:00", end="09:00")
    assert next(iter_nominal(opens, day("2026-12-16")), None) == day("2026-12-16")
    overnight = rule(start_date="2026-01-05", repeat="daily", start="22:00", end="06:00", end_day=1)
    assert next(iter_nominal(overnight, day("2026-12-16")), None) == day("2026-12-16")


def _refused(**fields: Any) -> ServiceValidationError:
    data = {"id": "r1", "target_type": "frame", "target_id": "F1", **fields}
    with pytest.raises(ServiceValidationError) as caught:
        incoming_rotation(data, None, date(2026, 12, 17))
    return caught.value


@pytest.mark.parametrize(
    ("field", "value"),
    [("skip", ["9999-12-31"]), ("add", ["9999-12-31"]), ("end_date", "0999-12-31")],
)
def test_a_date_outside_the_years_1000_to_2999_is_a_rule_invalid_with_its_field(
    field: str, value: Any
) -> None:
    item = {"id": "a", "start_date": "2026-12-20", "repeat": "daily", "end_day": 1, field: value}
    err = _refused(rules=[item])
    assert err.translation_key == "rule_invalid"
    assert err.translation_placeholders is not None
    assert err.translation_placeholders["error"].startswith(field)


def test_a_start_date_at_the_start_of_the_calendar_is_listed_as_an_error_not_fatal() -> None:
    edge = {
        "id": "a",
        "start_date": "0001-01-01",
        "repeat": "daily",
        "start": "08:00",
        "end": "09:00",
    }
    fine = {
        "id": "b",
        "start_date": "2026-12-16",
        "repeat": "daily",
        "start": "08:00",
        "end": "09:00",
    }
    result = rules_preview([edge, fine], "albums", "2026-12", 5, now=NOW, zone=BERLIN)
    assert result["errors"] == [{"rule_id": "a", "key": "rule_invalid"}]
    assert [r["rule_id"] for r in result["rules"]] == ["b"]


def test_the_dates_that_bound_the_years_stay_accepted() -> None:
    rows = [{"id": "a", "start_date": "1000-01-01", "end_date": "2999-12-31", "repeat": "daily"}]
    assert incoming_rotation({"id": "r1", "rules": rows}, None, date(2026, 12, 17))["rules"]
    assert TimeRule.from_dict(rows[0]).start_date == "1000-01-01"
