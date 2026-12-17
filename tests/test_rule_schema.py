"""Tests for the shape check of the rules and conditions a panel sends."""

from __future__ import annotations

from datetime import date
from typing import Any

from homeassistant.exceptions import ServiceValidationError
import pytest

from custom_components.artframe_studio.storage_rotations import incoming_rotation

TODAY = date(2026, 12, 16)


def _refused(**fields: Any) -> ServiceValidationError:
    data = {"id": "r1", "target_type": "frame", "target_id": "F1", **fields}
    with pytest.raises(ServiceValidationError) as caught:
        incoming_rotation(data, None, TODAY)
    return caught.value


def test_rule_schema_maps_a_missing_start_date_to_rule_invalid() -> None:
    err = _refused(rules=[{"id": "kim", "weekdays": [0]}])
    assert err.translation_key == "rule_invalid"
    assert err.translation_placeholders == {"rule": "kim", "error": "start_date"}


def test_rule_schema_maps_a_string_every_to_rule_invalid_with_the_field() -> None:
    err = _refused(rules=[{"id": "kim", "start_date": "2026-12-16", "every": "2"}])
    assert err.translation_key == "rule_invalid"
    assert err.translation_placeholders == {"rule": "kim", "error": "every"}
    # The field path reaches into a list: the second skipped date is no date.
    err = _refused(
        rules=[{"id": "kim", "start_date": "2026-12-16", "skip": ["2026-12-20", "soon"]}]
    )
    assert err.translation_placeholders == {"rule": "kim", "error": "skip[1]"}


def test_rule_schema_names_the_index_when_the_id_is_missing() -> None:
    ok = {"id": "a", "start_date": "2026-12-16"}
    err = _refused(rules=[ok, {"start_date": "2026-12-16"}])
    assert err.translation_key == "rule_invalid"
    assert err.translation_placeholders == {"rule": "#2", "error": "id"}
