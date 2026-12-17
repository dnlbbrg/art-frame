"""Zone dependent half of the time rule engine: instants, spans, activity and the daily load.

Pure like `time_rules.py`: no Home Assistant import, no clock, no host zone. Every function takes
`now` (aware) or a `date` and the `zone` as arguments; callers pass Home Assistant's zone.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from collections.abc import Hashable, Iterable, Iterator, Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from functools import lru_cache
import heapq
from itertools import islice
from math import ceil
from typing import Any, Literal
from zoneinfo import ZoneInfo

from .models_rules import Outside, TimeRule
from .time_rules import LOOKBACK_DAYS, RULE_MAX_DAYS, iter_nominal, wall_occurrences

BUDGET_PERIOD_DAYS = 400  # one full period of the longest rhythm plus a window (3)
_NORMAL_DAY = 1440
_DAY = timedelta(days=1)
_MINUTE = timedelta(minutes=1)


@dataclass(frozen=True, slots=True)
class Span:
    """One occurrence as a pair of instants."""

    rule_id: str
    album_id: str
    nominal: date
    start: datetime  # aware, UTC
    end: datetime  # aware, UTC
    added: bool


class _Keyed:
    """Cache argument that hashes by `key` and carries the unhashable `value` along."""

    __slots__ = ("key", "value")

    def __init__(self, key: Hashable, value: Any) -> None:
        self.key = key
        self.value = value

    def __hash__(self) -> int:
        return hash(self.key)

    def __eq__(self, other: object) -> bool:
        return isinstance(other, _Keyed) and self.key == other.key


def resolve(wall: datetime, zone: ZoneInfo, edge: Literal["start", "end"]) -> datetime:
    """Turn a naive wall clock time into a UTC instant (1.5).

    A time that exists once is that instant. In the spring gap both edges give the first instant
    after the gap. In the autumn overlap a start takes the first instance (`fold=0`) and an end the
    second (`fold=1`).
    """
    instant = wall.replace(tzinfo=zone, fold=0 if edge == "start" else 1).astimezone(UTC)
    if instant.astimezone(zone).replace(tzinfo=None) == wall:
        return instant
    before = wall.replace(tzinfo=zone, fold=0).utcoffset() or timedelta(0)
    after = wall.replace(tzinfo=zone, fold=1).utcoffset() or timedelta(0)
    probe = (wall - after).replace(tzinfo=UTC)
    for _ in range(int((after - before) / _MINUTE) + 1):
        if probe.astimezone(zone).utcoffset() == after:
            return probe
        probe += _MINUTE
    return instant


@lru_cache(maxsize=4096)
def _day_spans(keyed: _Keyed, day: date) -> tuple[Span, ...]:
    """Return the spans of the occurrences with nominal date `day` (cached per key)."""
    rule, zone = keyed.value
    out: list[Span] = []
    for occ in wall_occurrences(rule, day, day):
        start = resolve(occ.start, zone, "start")
        end = resolve(occ.end, zone, "end")
        # No span when both ends are in the spring gap, or the rule is empty (an end that is no
        # later than the start on the wall clock): the autumn overlap would make it an hour.
        if end > start and occ.end > occ.start:
            out.append(Span(rule.id, rule.album_id, occ.nominal, start, end, occ.state == "added"))
    return tuple(out)


def _rule_key(rule: TimeRule, zone: ZoneInfo) -> _Keyed:
    # shortcut: a zone without a key would share cache entries, upgrade if one is ever passed
    return _Keyed((rule.key(), zone.key), (rule, zone))


def _rule_spans(rule: TimeRule, zone: ZoneInfo, first: date, last: date) -> Iterator[Span]:
    keyed = _rule_key(rule, zone)
    for ordinal in range(first.toordinal(), last.toordinal() + 1):
        yield from _day_spans(keyed, date.fromordinal(ordinal))


def spans(rules: Sequence[TimeRule], start: datetime, end: datetime, zone: ZoneInfo) -> list[Span]:
    """Return the spans overlapping [start, end), ordered by start."""
    first = start.astimezone(zone).date() - timedelta(days=LOOKBACK_DAYS)
    last = end.astimezone(zone).date()
    found = [
        span
        for rule in rules
        for span in _rule_spans(rule, zone, first, last)
        if span.end > start and span.start < end
    ]
    return sorted(found, key=lambda s: (s.start, s.end))


def is_active(rule: TimeRule, now: datetime, zone: ZoneInfo) -> bool:
    """Return True when a span of the rule contains `now` (half open)."""
    today = now.astimezone(zone).date()
    around = _rule_spans(rule, zone, today - timedelta(days=LOOKBACK_DAYS), today)
    return any(span.start <= now < span.end for span in around)


def _iter_spans(rule: TimeRule, now: datetime, zone: ZoneInfo) -> Iterator[Span]:
    """Yield the spans ending after `now`, ordered by start, lazily and without a horizon."""
    first = now.astimezone(zone).date() - timedelta(days=LOOKBACK_DAYS)
    # Nothing runs before the start date, so earlier nominal dates only matter for a week before it.
    rhythm_first = max(first, date.fromisoformat(rule.start_date) - timedelta(days=RULE_MAX_DAYS))
    adds = sorted(d for d in map(date.fromisoformat, rule.add) if d >= first)
    keyed = _rule_key(rule, zone)
    cut = date.fromisoformat(rule.start_date)
    # A clipped occurrence starts at the cut and an added one before it, so by nominal date they
    # can be out of order. Every span of a date up to the start date starts at or before the cut
    # and every later one after it: sort that first group, stream the rest.
    early: list[Span] = []
    last: date | None = None
    for day in heapq.merge(iter_nominal(rule, rhythm_first), adds):
        if day == last:
            continue
        last = day
        found = (s for s in _day_spans(keyed, day) if s.end > now)
        if day <= cut:
            early.extend(found)
            continue
        if early:
            yield from sorted(early, key=lambda s: (s.start, s.end))
            early = []
        yield from found
    yield from sorted(early, key=lambda s: (s.start, s.end))


def next_span(rule: TimeRule, now: datetime, zone: ZoneInfo) -> Span | None:
    """Return the running span or else the next one, exact and without a horizon."""
    return next(_iter_spans(rule, now, zone), None)


def next_occurrences(rule: TimeRule, now: datetime, n: int, zone: ZoneInfo) -> list[Span]:
    """Return the first `n` spans ending after `now`, the running one first."""
    return list(islice(_iter_spans(rule, now, zone), n))


def active_rules(rules: Sequence[TimeRule], now: datetime, zone: ZoneInfo) -> list[TimeRule]:
    """Return the rules active at `now` in list order."""
    return [rule for rule in rules if is_active(rule, now, zone)]


def album_rule(rules: Sequence[TimeRule], now: datetime, zone: ZoneInfo) -> TimeRule | None:
    """Return the first active rule that has an album, else None (1.6)."""
    return next((rule for rule in active_rules(rules, now, zone) if rule.album_id), None)


def merged_next(rules: Sequence[TimeRule], now: datetime, n: int, zone: ZoneInfo) -> list[Span]:
    """Return the next `n` spans over all rules by start; overlapping rules stay separate."""
    streams = (_iter_spans(rule, now, zone) for rule in rules)
    return list(islice(heapq.merge(*streams, key=lambda s: (s.start, s.end)), n))


def next_start(rules: Sequence[TimeRule], now: datetime, zone: ZoneInfo) -> datetime | None:
    """Return the earliest span start after `now` over all rules, None when every rule has ended."""
    starts = (
        next((s.start for s in _iter_spans(rule, now, zone) if s.start > now), None)
        for rule in rules
    )
    return min((start for start in starts if start is not None), default=None)


def ended(rules: Sequence[TimeRule], now: datetime, zone: ZoneInfo) -> bool:
    """Return True when there are rules and none has a span ending after `now` (1.7)."""
    return bool(rules) and all(next_span(rule, now, zone) is None for rule in rules)


@lru_cache(maxsize=4096)
def _day_start(day: date, zone: ZoneInfo) -> datetime:
    """Return midnight of the local day as an instant, resolved with the start rule (1.5)."""
    return resolve(datetime.combine(day, time.min), zone, "start")


def _bucket(
    found: Iterable[Span], zone: ZoneInfo
) -> tuple[dict[date, list[tuple[datetime, datetime]]], Counter[date]]:
    """Split spans over the local days they touch; count the span starts per local day."""
    parts: dict[date, list[tuple[datetime, datetime]]] = defaultdict(list)
    openings: Counter[date] = Counter()
    for span in found:
        day = span.start.astimezone(zone).date()
        openings[day] += 1
        while True:
            low, high = _day_start(day, zone), _day_start(day + _DAY, zone)
            if min(high, span.end) > max(low, span.start):
                parts[day].append((max(low, span.start), min(high, span.end)))
            if high >= span.end:
                break
            day += _DAY
    return parts, openings


def _union_minutes(parts: Iterable[tuple[datetime, datetime]]) -> int:
    """Return the real minutes covered by the union of the intervals."""
    total = timedelta(0)
    reach: datetime | None = None
    for low, high in sorted(parts):
        if reach is None or low >= reach:
            total += high - low
        elif high > reach:
            total += high - reach
        reach = high if reach is None else max(reach, high)
    return total // _MINUTE


def day_load(rules: Sequence[TimeRule], day: date, zone: ZoneInfo) -> tuple[int, int]:
    """Return (real active minutes, openings) of the local day over all rules (3)."""
    found = spans(rules, _day_start(day, zone), _day_start(day + _DAY, zone), zone)
    parts, openings = _bucket(found, zone)
    return _union_minutes(parts[day]), openings[day]


@lru_cache(maxsize=256)
def _busiest(keyed: _Keyed) -> tuple[date, int]:
    rules, interval, outside, today, zone = keyed.value
    normal = ceil(_NORMAL_DAY / interval)
    if not rules:
        return today, normal
    latest = max(today, *(date.fromisoformat(rule.start_date) for rule in rules))
    last = latest + timedelta(days=BUDGET_PERIOD_DAYS)
    parts, openings = _bucket(
        spans(rules, _day_start(today, zone), _day_start(last + _DAY, zone), zone), zone
    )
    best = (today, -1)
    for ordinal in range(today.toordinal(), last.toordinal() + 1):
        day = date.fromordinal(ordinal)
        minutes = (
            _NORMAL_DAY if outside == "source" else min(_union_minutes(parts[day]), _NORMAL_DAY)
        )
        if ceil(minutes / interval) + openings[day] > best[1]:
            best = (day, ceil(minutes / interval) + openings[day])
    return best


def busiest_day(
    rules: Sequence[TimeRule], interval: int, outside: Outside, today: date, zone: ZoneInfo
) -> tuple[date, int]:
    """Return the local day with the most changes and that count, over the budget range (3).

    The range runs from `today` to 400 days past the latest start date. A day counts
    `ceil(min(active minutes, 1440) / interval)` plus its openings; the cap keeps the 25 hour
    autumn day at the normal day. `outside` "source" makes every day fully active. Without rules
    it is the normal day. Ties go to the earlier day.
    """
    keys = tuple(rule.key() for rule in rules)
    return _busiest(
        _Keyed((keys, interval, outside, zone.key, today), (rules, interval, outside, today, zone))
    )
