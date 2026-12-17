"""Pure date half of the time rule engine: which occurrences a rule has, without any time zone.

No Home Assistant import, no clock, no I/O: every function takes dates and returns the same result
for the same input. All arithmetic runs on `date` values and day numbers (`toordinal`), wall clock
values are naive datetimes. The zone dependent half (instants, spans, activity, budget) is in
`time_rules_zone.py`.
"""

from __future__ import annotations

from calendar import monthrange
from collections.abc import Iterator
from dataclasses import dataclass, replace
from datetime import date, datetime, time, timedelta
from itertools import islice
from typing import Literal

from .models_rules import TimeRule

LOOKBACK_DAYS = 8  # an occurrence is at most 7 days long
RULE_MAX_DAYS = 7
RULE_AHEAD_DAYS = 365
RULE_EXCEPTIONS_MAX = 100
RULE_EXCEPTION_KEEP_DAYS = 35
_EVERY_MAX = {"daily": 365, "weekly": 52, "monthly": 12}


@dataclass(frozen=True, slots=True)
class WallOccurrence:
    """One occurrence of a rule on the wall clock."""

    rule_id: str
    nominal: date  # the occurrence's date (the key of skip and add)
    start: datetime  # naive wall clock, after clipping
    end: datetime  # naive wall clock
    state: Literal["on", "skipped", "added"]
    clipped: bool  # started before the start date and was cut at its midnight


def _iterable(rule: TimeRule) -> bool:
    """Return True when stepping the rhythm of the rule is safe and ends in dates.

    A rule whose window is empty or ends before it starts never yields a span, so it is not
    stepped: nothing ahead of it would ever stop the search (stored legacy rules and drafts are
    not validated).
    """
    if rule.every < 1:
        return False
    start, end = _minutes(rule.start), _minutes(rule.end)
    if start is None or end is None or rule.end_day * 1440 + end - start <= 0:
        return False
    if rule.repeat == "weekly":
        return bool(rule.weekdays) and all(0 <= d <= 6 for d in rule.weekdays)
    if rule.repeat == "monthly":
        if rule.month_day is not None:
            return rule.month_day == -1 or 1 <= rule.month_day <= 28
        return (
            rule.month_week in (-1, 1, 2, 3, 4)
            and rule.month_weekday is not None
            and 0 <= rule.month_weekday <= 6
        )
    return rule.repeat == "daily"


def _month_date(rule: TimeRule, year: int, month: int) -> date | None:
    last = monthrange(year, month)[1]
    if rule.month_day is not None:
        day = last if rule.month_day == -1 else rule.month_day
        return date(year, month, day) if day <= last else None
    weekday = rule.month_weekday or 0
    if rule.month_week == -1:
        return date(year, month, last - (date(year, month, last).weekday() - weekday) % 7)
    day = 1 + (weekday - date(year, month, 1).weekday()) % 7 + 7 * ((rule.month_week or 1) - 1)
    return date(year, month, day) if day <= last else None


def _monday(day: date) -> int:
    return day.toordinal() - day.weekday()


def _rhythm(rule: TimeRule, first: date) -> Iterator[date]:
    """Step the rhythm of 1.3 from `first` on, ascending, without the end date."""
    start = date.fromisoformat(rule.start_date)
    if rule.repeat == "daily":
        ordinal = first.toordinal() + (start.toordinal() - first.toordinal()) % rule.every
        while True:
            yield date.fromordinal(ordinal)
            ordinal += rule.every
    elif rule.repeat == "weekly":
        week0 = _monday(start)
        week = (_monday(first) - week0) // 7
        week += -week % rule.every
        while True:
            for weekday in sorted(set(rule.weekdays)):
                day = date.fromordinal(week0 + 7 * week + weekday)
                if day >= first:
                    yield day
            week += rule.every
    else:
        index = first.year * 12 + first.month - 1
        index += (start.year * 12 + start.month - 1 - index) % rule.every
        while True:
            year, month0 = divmod(index, 12)
            found = _month_date(rule, year, month0 + 1)
            if found is not None and found >= first:
                yield found
            index += rule.every


def iter_nominal(rule: TimeRule, first: date) -> Iterator[date]:
    """Yield the nominal dates from `first` on, ascending, stopping after the end date.

    Steps the rhythm (days, weeks, months), never day by day. A rule without an end date runs on
    forever; a rule that cannot be stepped (see `problems`) yields nothing.
    """
    if not _iterable(rule):
        return
    last = date.fromisoformat(rule.end_date) if rule.end_date else date.max
    try:
        for day in _rhythm(rule, first):
            if day > last:
                return
            yield day
    except ValueError, OverflowError:  # ran past year 9999
        return


def nominal_dates(rule: TimeRule, first: date, last: date) -> list[date]:
    """Return the nominal dates from `first` to `last`, both inclusive."""
    out: list[date] = []
    for day in iter_nominal(rule, first):
        if day > last:
            break
        out.append(day)
    return out


def _hm(text: str) -> time:
    return time.fromisoformat(text)


def _window(rule: TimeRule, day: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(day, _hm(rule.start)),
        datetime.combine(day + timedelta(days=rule.end_day), _hm(rule.end)),
    )


def _rhythm_occurrence(rule: TimeRule, day: date) -> WallOccurrence | None:
    """Return the occurrence the rhythm gives on `day`, clipped at the start date, or None."""
    start, end = _window(rule, day)
    cut = datetime.combine(date.fromisoformat(rule.start_date), time.min)
    if end <= cut:
        return None
    clipped = start < cut
    return WallOccurrence(rule.id, day, cut if clipped else start, end, "on", clipped)


def _dates(values: list[str]) -> set[date]:
    return {date.fromisoformat(v) for v in values}


def wall_occurrences(
    rule: TimeRule, first: date, last: date, *, with_skipped: bool = False
) -> list[WallOccurrence]:
    """Return the occurrences with a nominal date in the range, ordered by start (1.3, 1.4).

    A skipped occurrence is left out, or listed with state "skipped" for the month view. An added
    date is a full, unclipped occurrence; it is not listed twice when it is a nominal date that
    happens anyway.
    """
    nominal = set(nominal_dates(rule, first, last))
    skip = _dates(rule.skip)
    add = {d for d in _dates(rule.add) if first <= d <= last}
    out: list[WallOccurrence] = []
    for day in sorted(nominal | add):
        occurrence = _rhythm_occurrence(rule, day) if day in nominal else None
        skipped = occurrence is not None and day in skip
        if skipped and with_skipped and occurrence:
            out.append(replace(occurrence, state="skipped"))
        if day in add and (occurrence is None or skipped or occurrence.clipped):
            start, end = _window(rule, day)
            out.append(WallOccurrence(rule.id, day, start, end, "added", False))
        elif occurrence is not None and not skipped:
            out.append(occurrence)
    return sorted(out, key=lambda o: (o.start, o.nominal))


def _rhythm_on(rule: TimeRule, day: date) -> WallOccurrence | None:
    """Return the occurrence the rhythm gives on `day` when `day` is a nominal date, else None."""
    if next(iter_nominal(rule, day), None) != day:
        return None
    return _rhythm_occurrence(rule, day)


def inert_exceptions(rule: TimeRule) -> tuple[list[str], list[str]]:
    """Return the (skip, add) dates that have no effect now, sorted (1.4). Nothing is rewritten."""
    skip = _dates(rule.skip)
    inert_skip = [d.isoformat() for d in sorted(skip) if _rhythm_on(rule, d) is None]
    inert_add: list[str] = []
    for day in sorted(_dates(rule.add)):
        occurrence = _rhythm_on(rule, day)
        if occurrence is not None and not occurrence.clipped and day not in skip:
            inert_add.append(day.isoformat())
    return inert_skip, inert_add


def _first_rhythm_occurrence(rule: TimeRule) -> WallOccurrence | None:
    """Return the first occurrence of the rhythm that happens, from the start date on."""
    skip = _dates(rule.skip)
    first = date.fromisoformat(rule.start_date) - timedelta(days=RULE_MAX_DAYS)
    # At most 7 nominal dates lie before the start date, then one per skip, then one that happens.
    for day in islice(iter_nominal(rule, first), len(skip) + RULE_MAX_DAYS + 1):
        occurrence = _rhythm_occurrence(rule, day)
        if occurrence is not None and day not in skip:
            return occurrence
    return None


def first_occurrence(rule: TimeRule) -> WallOccurrence | None:
    """Return the first occurrence that happens from the start date on, or the earliest add date."""
    rhythm = _first_rhythm_occurrence(rule)
    adds = sorted(_dates(rule.add))
    if not adds:
        return rhythm
    day = adds[0]
    start, end = _window(rule, day)
    # By start, not by nominal date: a clipped occurrence starts at its cut, after an early add.
    if rhythm is not None and (
        rhythm.start < start or (rhythm.start == start and not rhythm.clipped)
    ):
        return rhythm
    return WallOccurrence(rule.id, day, start, end, "added", False)


def prune_exceptions(rule: TimeRule, today: date) -> TimeRule:
    """Return the rule without exceptions whose occurrence ended over 35 days before `today`."""
    limit = today - timedelta(days=RULE_EXCEPTION_KEEP_DAYS)

    def keep(value: str) -> bool:
        return date.fromisoformat(value) + timedelta(days=rule.end_day) >= limit

    return replace(
        rule,
        skip=[v for v in rule.skip if keep(v)],
        add=[v for v in rule.add if keep(v)],
    )


def _minutes(text: str) -> int | None:
    try:
        value = time.fromisoformat(text)
    except ValueError:
        return None
    return value.hour * 60 + value.minute if len(text) == 5 else None


def _month_fields_ok(rule: TimeRule) -> bool:
    by_day = rule.month_day is not None
    by_week = rule.month_week is not None or rule.month_weekday is not None
    if rule.repeat != "monthly":
        return not (by_day or by_week)
    if by_day == by_week:  # exactly one of the two ways to name the day
        return False
    if rule.month_day is not None:
        return rule.month_day == -1 or 1 <= rule.month_day <= 28
    return (
        rule.month_week in (-1, 1, 2, 3, 4)
        and rule.month_weekday is not None
        and 0 <= rule.month_weekday <= 6
    )


def _wellformed(rule: TimeRule) -> bool:
    """Return True when every field has its type and range (the schema owns the types)."""
    if rule.repeat not in _EVERY_MAX or not 1 <= rule.every <= _EVERY_MAX[rule.repeat]:
        return False
    if (rule.repeat != "weekly" and rule.weekdays) or not all(0 <= d <= 6 for d in rule.weekdays):
        return False
    if not _month_fields_ok(rule) or not 0 <= rule.end_day <= RULE_MAX_DAYS:
        return False
    if _minutes(rule.start) is None or _minutes(rule.end) is None:
        return False
    try:
        for text in (rule.start_date, rule.end_date or rule.start_date, *rule.skip, *rule.add):
            date.fromisoformat(text)
    except ValueError:
        return False
    return True


def _window_problems(rule: TimeRule) -> list[str]:
    """Return the keys for the length of the window and the order of the dates (1.2)."""
    out: list[str] = []
    length = rule.end_day * 1440 + (_minutes(rule.end) or 0) - (_minutes(rule.start) or 0)
    if length == 0:
        out.append("rule_empty")
    elif length < 0:
        out.append("rule_ends_before_start")
    elif length > RULE_MAX_DAYS * 1440:
        out.append("rule_too_long")
    if rule.end_date and rule.end_date < rule.start_date:  # ISO dates sort like dates
        out.append("rule_dates")
    return out


def problems(rule: TimeRule, today: date | None = None) -> list[str]:
    """Return the validation keys of the rule in the order of the error table (1.2, 5.7).

    With `today` it also checks the one year limit (`rule_far`). Pure: no clock.
    """
    if not _wellformed(rule):
        return ["rule_invalid"]
    out = ["rule_invalid"] if set(rule.skip) & set(rule.add) else []
    if rule.repeat == "weekly" and not rule.weekdays:
        out.append("rule_no_days")
    out += _window_problems(rule)
    broken = bool(out)
    limit = None if today is None else today + timedelta(days=RULE_AHEAD_DAYS)
    if limit and (
        date.fromisoformat(rule.start_date) > limit or any(d > limit for d in _dates(rule.add))
    ):
        out.append("rule_far")
    if not broken and not rule.add and _first_rhythm_occurrence(rule) is None:
        out.append("rule_never")
    if len(rule.skip) > RULE_EXCEPTIONS_MAX or len(rule.add) > RULE_EXCEPTIONS_MAX:
        out.append("rule_exceptions")
    return out
