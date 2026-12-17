"""What the rule editor shows for a draft: the next times, each rule's facts and a month grid.

Pure: it reads the draft rules, `now` and the zone, and answers wall clock strings in Home
Assistant's zone, so the panel never does date arithmetic of its own (5.8).
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import probatio

from .models_rules import TimeRule
from .storage_rotations import RULE_SCHEMA, item_name
from .time_rules import (
    RULE_MAX_DAYS,
    WallOccurrence,
    first_occurrence,
    inert_exceptions,
    problems,
    wall_occurrences,
)
from .time_rules_zone import Span, active_rules, ended, merged_next, next_span

GRID_DAYS = 42  # six weeks of the month grid, from the Monday on or before the 1st
_DAY = timedelta(days=1)
_MINUTE = timedelta(minutes=1)


def checked_rules(
    raw: list[Any], source: str, today: date
) -> tuple[list[TimeRule], list[dict[str, str]]]:
    """Split the draft into the rules that hold and the `{rule_id, key}` errors of the others.

    Each rule is checked on its own: a failure of the schema is `rule_invalid`, else the first of
    its `problems`, else `rule_album_source`. A repeated id is `rule_invalid` for the later rule.
    """
    rules: list[TimeRule] = []
    errors: list[dict[str, str]] = []
    for index, item in enumerate(raw):
        name = item_name(item, "id", index)
        try:
            rule = TimeRule.from_dict(RULE_SCHEMA(item))
        except probatio.Invalid:
            errors.append({"rule_id": name, "key": "rule_invalid"})
            continue
        found = problems(rule, today)
        if any(r.id == rule.id for r in rules):
            found = ["rule_invalid"]
        elif not found and source == "frame" and rule.album_id:
            found = ["rule_album_source"]
        if found:
            errors.append({"rule_id": name, "key": found[0]})
        else:
            rules.append(rule)
    return rules, errors


def _entry(occurrence: WallOccurrence, running: bool = False) -> dict[str, Any]:
    start, end = occurrence.start, occurrence.end
    return {
        "rule_id": occurrence.rule_id,
        "start_date": start.date().isoformat(),
        "start_time": start.strftime("%H:%M"),
        "end_date": end.date().isoformat(),
        "end_time": end.strftime("%H:%M"),
        "all_day": start.time() == end.time() == time.min,
        "now": running,
        "added": occurrence.state == "added",
        "clipped": occurrence.clipped,
    }


def _span_entry(rule: TimeRule, span: Span, now: datetime) -> dict[str, Any]:
    """Return the span as the wall clock occurrence it came from."""
    occurrence = wall_occurrences(rule, span.nominal, span.nominal)[0]
    return _entry(occurrence, span.start <= now < span.end)


def _rule_preview(rule: TimeRule, span: Span | None, now: datetime) -> dict[str, Any]:
    first = first_occurrence(rule)
    inert_skip, inert_add = inert_exceptions(rule)
    start = date.fromisoformat(rule.start_date)
    monday = start - timedelta(days=start.weekday())
    return {
        "rule_id": rule.id,
        "next": _span_entry(rule, span, now) if span else None,
        "first": _entry(first) if first else None,
        "week_zero": monday.isoformat() if rule.repeat == "weekly" else None,
        "ended": span is None,
        "inert_skip": inert_skip,
        "inert_add": inert_add,
    }


def _month(rules: list[TimeRule], month: str) -> dict[str, Any]:
    """Return the 42 days of the grid with the bar of each occurrence part that falls on a day."""
    first = date(int(month[:4]), int(month[5:7]), 1)
    days = [first - timedelta(days=first.weekday()) + timedelta(days=i) for i in range(GRID_DAYS)]
    bars: dict[date, list[dict[str, Any]]] = {day: [] for day in days}
    for rule in rules:
        # An occurrence of the last 7 nominal days before the grid can still reach into it.
        found = wall_occurrences(
            rule, days[0] - timedelta(days=RULE_MAX_DAYS), days[-1], with_skipped=True
        )
        for occurrence in found:
            for offset in range((occurrence.end.date() - occurrence.start.date()).days + 1):
                day = occurrence.start.date() + timedelta(days=offset)
                midnight = datetime.combine(day, time.min)
                low, high = max(occurrence.start, midnight), min(occurrence.end, midnight + _DAY)
                if day in bars and high > low:
                    bars[day].append(
                        {
                            "from": int((low - midnight) / _MINUTE),
                            "to": int((high - midnight) / _MINUTE),
                            "rule_id": rule.id,
                            "state": occurrence.state,
                            "nominal": occurrence.nominal.isoformat(),
                        }
                    )
    return {
        "month": month,
        "days": [{"date": day.isoformat(), "bars": bars[day]} for day in days],
    }


def rules_preview(
    raw: list[Any],
    source: str,
    month: str,
    count: int,
    *,
    now: datetime,
    zone: ZoneInfo,
    outside: str = "hold",
) -> dict[str, Any]:
    """Return the `RulesPreview` of the draft rules (5.8); a bad rule is listed, not fatal.

    A draft that keeps running with its own source outside its rules (`outside` "source") is
    never `ended`: it still changes pictures after its last rule.
    """
    today = now.astimezone(zone).date()
    rules, errors = checked_rules(raw, source, today)
    own = {rule.id: next_span(rule, now, zone) for rule in rules}
    upcoming = merged_next(rules, now, count, zone)
    seen = {(span.rule_id, span.start) for span in upcoming}
    # Every rule shows up at least once, also a fortnightly one beside a dense weekday rule.
    extra = [s for s in own.values() if s is not None and (s.rule_id, s.start) not in seen]
    by_id = {rule.id: rule for rule in rules}
    return {
        "today": today.isoformat(),
        "time_zone": zone.key,
        "errors": errors,
        "next": [
            _span_entry(by_id[span.rule_id], span, now)
            for span in sorted([*upcoming, *extra], key=lambda s: (s.start, s.end))
        ],
        "rules": [_rule_preview(rule, own[rule.id], now) for rule in rules],
        "month": _month(rules, month),
        "active": bool(active_rules(rules, now, zone)),
        "ended": outside != "source" and ended(rules, now, zone),
    }
