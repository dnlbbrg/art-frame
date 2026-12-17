"""Tests for the rotations 1.3 migration: windows become rules, only_when becomes a condition."""

from __future__ import annotations

import copy
from datetime import UTC, date, datetime, timedelta
import json
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.models_schedule import Rotation, normalized
from custom_components.artframe_studio.storage import MIGRATIONS
from custom_components.artframe_studio.storage_rotations import (
    MIGRATION_START_DATE,
    incoming_rotation,
    migrate_rotation_1_3,
)
from custom_components.artframe_studio.time_rules_zone import album_rule, spans

BERLIN = ZoneInfo("Europe/Berlin")
FIXTURE = Path(__file__).parent / "fixtures" / "stores_v1" / "rotations.json"


def _stored(**fields: Any) -> dict[str, Any]:
    """Return a rotation as 1.2 stored it."""
    return {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": "A",
        "interval_minutes": 60,
        "windows": [],
        "order": "shuffle",
        "enabled": True,
        "name": None,
        "only_when": None,
        "source": "albums",
        "album_ids": ["A"],
        "mode": "rotate",
        "replaces_place": False,
        **fields,
    }


def _window(days: list[int], start: str, end: str, album_id: str = "") -> dict[str, Any]:
    return {"days": days, "start": start, "end": end, "album_id": album_id}


def _rules(**fields: Any) -> list[dict[str, Any]]:
    return migrate_rotation_1_3(_stored(**fields))["rules"]


def test_rotations_1_2_to_1_3_turns_each_window_into_a_weekly_rule() -> None:
    windows = [_window([4, 0, 0], "08:00", "18:00", "B"), _window([5, 6], "10:00", "12:00")]
    migrated = MIGRATIONS["rotations"](2, {"rotations": [_stored(windows=windows)], "played": {}})
    [rotation] = migrated["rotations"]
    assert "windows" not in rotation
    assert "only_when" not in rotation
    assert rotation["outside"] == "hold"
    assert rotation["conditions"] == []
    first, second = (TimeRule.from_dict(r) for r in rotation["rules"])
    assert (first.id, first.repeat, first.every, first.weekdays) == ("w1", "weekly", 1, [0, 4])
    assert (first.start_date, first.start, first.end, first.end_day, first.album_id) == (
        MIGRATION_START_DATE,
        "08:00",
        "18:00",
        0,
        "B",
    )
    assert (second.id, second.weekdays, second.album_id) == ("w2", [5, 6], "")
    # The rest of the store passes through.
    assert migrated["played"] == {}
    # The result is a rotation the model reads.
    assert len(Rotation.from_dict(rotation).rules) == 2


def test_rotations_1_3_window_across_midnight_gets_end_day_one() -> None:
    [night, touching, short] = _rules(
        windows=[
            _window([0], "22:00", "06:00"),
            _window([1], "18:00", "18:00"),
            _window([2], "06:00", "22:00"),
        ]
    )
    assert (night["start"], night["end"], night["end_day"]) == ("22:00", "06:00", 1)
    # Equal times never covered a minute: end day 0 keeps it a rule without a span.
    assert (touching["start"], touching["end"], touching["end_day"]) == ("18:00", "18:00", 0)
    assert short["end_day"] == 0


def test_rotations_1_3_keeps_a_window_album_and_clears_one_equal_to_own() -> None:
    rules = _rules(
        album_ids=["A", "B"],
        windows=[
            _window([0], "08:00", "10:00", "C"),
            _window([1], "08:00", "10:00", "B"),
            _window([2], "08:00", "10:00"),
        ],
    )
    # An album of the source meant the whole source; one outside it narrowed the window.
    assert [r["album_id"] for r in rules] == ["C", "", ""]


def test_rotations_1_3_clears_window_albums_of_a_library_and_a_frame_rotation() -> None:
    windows = [_window([0], "08:00", "10:00", "C")]
    assert _rules(source="library", windows=windows)[0]["album_id"] == ""
    assert _rules(source="frame", windows=windows)[0]["album_id"] == ""


def test_rotations_1_3_keeps_empty_and_dayless_windows_as_never_occurring_rules() -> None:
    rules = _rules(
        windows=[_window([0], "07:00", "07:00"), _window([], "08:00", "10:00")],
    )
    assert [(r["id"], r["weekdays"], r["start"], r["end"]) for r in rules] == [
        ("w1", [0], "07:00", "07:00"),
        ("w2", [], "08:00", "10:00"),
    ]
    rule = [TimeRule.from_dict(r) for r in rules]
    assert (
        spans(rule, datetime(2026, 12, 1, tzinfo=UTC), datetime(2027, 3, 1, tzinfo=UTC), BERLIN)
        == []
    )


def test_rotations_1_3_moves_only_when_into_conditions() -> None:
    migrated = migrate_rotation_1_3(_stored(only_when="input_boolean.home"))
    assert migrated["conditions"] == [
        {"kind": "entity", "entity_id": "input_boolean.home", "persons": [], "state": "on"}
    ]
    assert "only_when" not in migrated


def test_rotations_1_3_keeps_a_light_only_when_as_entity_condition() -> None:
    # A person entity is refused on the next save, a light is a normal entity condition.
    [condition] = migrate_rotation_1_3(_stored(only_when="light.hall"))["conditions"]
    assert (condition["kind"], condition["entity_id"], condition["state"]) == (
        "entity",
        "light.hall",
        "on",
    )


def test_rotations_1_3_keeps_an_interval_outside_the_range() -> None:
    for minutes in (1, 14, 10081):
        assert (
            migrate_rotation_1_3(_stored(interval_minutes=minutes))["interval_minutes"] == minutes
        )


def test_rotations_1_1_data_reaches_1_3_without_loss() -> None:
    raw = json.loads(FIXTURE.read_text())
    data = copy.deepcopy(raw["data"])
    migrated = MIGRATIONS["rotations"](raw["minor_version"], data)
    [before] = raw["data"]["rotations"]
    [after] = migrated["rotations"]
    for key, value in before.items():
        if key not in ("windows", "only_when"):
            assert after[key] == value
    assert (after["rules"], after["outside"], after["conditions"]) == ([], "hold", [])
    assert (after["source"], after["album_ids"], after["mode"]) == ("albums", ["al1"], "rotate")
    for key in ("played", "last_run", "paused"):
        assert migrated[key] == raw["data"][key]
    assert Rotation.from_dict(after).rules == []


# ------------------------------------------------------------ the same minutes as the windows

_SWITCHES = {
    # (first UTC day of the fortnight around the switch, UTC instant of the switch, offsets)
    "spring": (datetime(2027, 3, 21, tzinfo=UTC), datetime(2027, 3, 28, 1, tzinfo=UTC), (1, 2)),
    "autumn": (datetime(2027, 10, 24, tzinfo=UTC), datetime(2027, 10, 31, 1, tzinfo=UTC), (2, 1)),
}
_WINDOWS = {
    "workdays": _window([0, 1, 2, 3, 4], "08:00", "18:00"),
    "nights": _window([0, 1, 2, 3, 4, 5, 6], "22:00", "06:00"),
    "to_half_past_two": _window([0, 1, 2, 3, 4, 5, 6], "22:00", "02:30"),
    "from_half_past_two": _window([0, 1, 2, 3, 4, 5, 6], "02:30", "04:00"),
    "empty": _window([0, 1, 2, 3, 4, 5, 6], "02:30", "02:30"),
}


def _clock(text: str) -> int:
    return int(text[:2]) * 60 + int(text[3:])


def _window_covers(window: dict[str, Any], wall: datetime) -> bool:
    """Return whether the window covered this wall clock minute, as the window code read it."""
    start, end, now = _clock(window["start"]), _clock(window["end"]), wall.hour * 60 + wall.minute
    wraps = start > end
    inside = (now >= start or now < end) if wraps else start <= now < end
    began = wall.weekday() - 1 if wraps and now < end else wall.weekday()
    return inside and began % 7 in window["days"]


def _old_minutes(window: dict[str, Any], first: datetime, switch: datetime, offsets: Any) -> set:
    """Every UTC minute of the fortnight the window covered, with a hand written zone offset."""
    covered = set()
    for step in range(14 * 1440):
        at = first + timedelta(minutes=step)
        hours = offsets[0] if at < switch else offsets[1]
        wall = (at + timedelta(hours=hours)).replace(tzinfo=None)
        if _window_covers(window, wall):
            covered.add(at)
    return covered


def _minutes_at(first: datetime, count: int) -> set[datetime]:
    return {first + timedelta(minutes=m) for m in range(count)}


def test_migrated_rules_match_the_windows_minute_by_minute() -> None:
    mismatches = []
    for name, (first, switch, offsets) in _SWITCHES.items():
        for label, window in _WINDOWS.items():
            [rule] = [TimeRule.from_dict(r) for r in _rules(windows=[window])]
            found = spans([rule], first, first + timedelta(days=14), BERLIN)
            new = {
                s.start + timedelta(minutes=m)
                for s in found
                for m in range((s.end - s.start) // timedelta(minutes=1))
            }
            new = {m for m in new if first <= m < first + timedelta(days=14)}
            old = _old_minutes(window, first, switch, offsets)
            # The two documented differences, both on the autumn night (1.5): the span of a
            # rule is continuous from its first start to its last end. A window that starts in
            # the repeated hour also covers the repeated minutes before its start time on the
            # second pass (01:00Z to 01:30Z), and one that ends in it no longer pauses between
            # the two passes (00:30Z to 01:00Z).
            if name == "autumn" and label == "from_half_past_two":
                old |= _minutes_at(datetime(2027, 10, 31, 1, tzinfo=UTC), 30)
            if name == "autumn" and label == "to_half_past_two":
                old |= _minutes_at(datetime(2027, 10, 31, 0, 30, tzinfo=UTC), 30)
            if new != old:
                mismatches.append((name, label, sorted(new ^ old)[:3]))
    assert mismatches == []


def test_migrated_overlapping_windows_pick_the_same_album() -> None:
    """The panel refused overlaps, so these are written by hand; each window has an album."""
    windows = [
        _window([0, 1, 2, 3, 4, 5, 6], "08:00", "12:00", "X"),
        _window([0, 1, 2, 3, 4, 5, 6], "10:00", "14:00", "Y"),
        _window([0, 1, 2, 3, 4, 5, 6], "11:00", "13:00", "Z"),
    ]
    rules = [TimeRule.from_dict(r) for r in _rules(windows=windows)]
    day = datetime(2026, 12, 14, tzinfo=UTC)
    mismatches = []
    for minute in range(1440):
        at = day + timedelta(minutes=minute)
        first = next((w["album_id"] for w in windows if _window_covers(w, at)), None)
        picked = album_rule(rules, at, ZoneInfo("UTC"))
        if (picked.album_id if picked else None) != first:
            mismatches.append(at.isoformat())
    assert mismatches == []


# ---------------------------------------------------------------- what the panel sends


def _incoming(data: dict[str, Any], stored: Rotation | None) -> dict[str, Any]:
    base = {
        "id": "r1",
        "target_type": "frame",
        "target_id": "F1",
        "album_id": "A",
        "interval_minutes": 60,
        "order": "shuffle",
        "enabled": True,
    }
    return incoming_rotation({**base, **data}, stored, date(2026, 12, 16))


def test_incoming_rotation_without_rules_keeps_the_stored_rules_and_outside() -> None:
    rule = TimeRule(id="kim", start_date="2026-12-16", weekdays=[2], album_id="B")
    stored = Rotation.from_dict(
        {
            **_stored(),
            "windows": [],
            "rules": [rule.to_dict()],
            "outside": "source",
            "conditions": [{"kind": "presence", "persons": ["person.kim"], "state": "home"}],
        }
    )
    # An older tab sends neither rules nor outside nor conditions: nothing is lost.
    resolved = _incoming({"interval_minutes": 30}, stored)
    assert resolved["rules"] == [rule.to_dict()]
    assert resolved["outside"] == "source"
    assert resolved["conditions"] == [c.to_dict() for c in stored.conditions]
    # A rotation that is new gets none.
    fresh = _incoming({}, None)
    assert (fresh["rules"], fresh["outside"], fresh["conditions"]) == ([], "hold", [])


def test_incoming_rotation_converts_windows_from_an_older_tab() -> None:
    stored = Rotation.from_dict({**_stored(), "rules": [], "outside": "source"})
    resolved = _incoming(
        {"windows": [_window([0], "22:00", "06:00", "B")], "only_when": "input_boolean.home"},
        stored,
    )
    assert "windows" not in resolved
    assert "only_when" not in resolved
    [rule] = resolved["rules"]
    assert (rule["id"], rule["end_day"], rule["album_id"], rule["weekdays"]) == ("w1", 1, "B", [0])
    assert resolved["conditions"][0]["entity_id"] == "input_boolean.home"
    assert resolved["outside"] == "source"
    assert Rotation.from_dict(resolved).rules[0].start == "22:00"


def test_normalized_keeps_rule_albums_and_exceptions() -> None:
    own = TimeRule(
        id="kim",
        start_date="2026-12-16",
        repeat="daily",
        every=1,
        weekdays=[],
        album_id="A",
        skip=["2027-01-05", "2027-01-03"],
        add=["2027-01-09"],
    )
    rotation = normalized(
        Rotation.from_dict(
            {**_stored(), "windows": [], "rules": [own.to_dict()], "outside": "source"}
        )
    )
    [kept] = rotation.rules
    # The rule album equals the rotation album and stays; inert exceptions survive a save.
    assert (kept.album_id, kept.skip, kept.add) == (
        "A",
        ["2027-01-03", "2027-01-05"],
        ["2027-01-09"],
    )
    assert rotation.outside == "source"
