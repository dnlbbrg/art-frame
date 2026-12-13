# ruff: noqa: D101, D102, D401, PLR0915
"""How long a frame battery will last.

Pure Python, no Home Assistant imports. Inputs are the battery readings of one
frame (local store first, recorder as backfill), the image changes of that frame
and optionally the refreshes per day the schedule plans. Output is an Estimate
with a status, a range in days and the dates behind it.

Nothing here makes a network request.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
import itertools
import math
from statistics import median
from typing import Any

DAY_SECONDS = 86400.0

# Gates. A range is shown only when all hold.
MIN_SPAN_DAYS = 3.0
MIN_DROP_STEPS = 4  # in reporting steps: 4 points when the frame reports whole percent
LOWER_BOUND_SPAN_DAYS = 14.0
# A range wider than this (high / low) reads like a shrug: only the cautious end is shown.
MAX_RANGE_RATIO = 2.0
# A rise of this many points (at least two reporting steps) over the lowest reading is a charge.
CHARGE_RISE_POINTS = 3
# A change of this many points at once needs a second reading before it counts (glitch guard).
JUMP_POINTS = 3
JUMP_CONFIRM_POINTS = 2
# A charge climbs over at least this many readings in a row: a frame's reading jitters by a few
# points around its wakes (43, 46, 40, 46), and one up-step of that is no charge.
CHARGE_MIN_READINGS = 3
# The frame's own noise is read from this many readings up to the climb's start, so an old
# discharge step or glitch no longer hides a real charge.
NOISE_READINGS = 4
# The level counts as rising while the latest rise is at most this old.
RISING_FRESH = timedelta(hours=2)
# No successful status poll for this long: hold the cautious end instead of extrapolating.
STALE_AFTER_DAYS = 2.0
# A plan this much faster or slower than the observed rate is a schedule change.
PLAN_CHANGE_RATIO = 1.25
# Separating idle drain from cost per refresh.
SEPARATE_MIN_DAYS = 7.0
SEPARATE_MIN_STEPS = 8
# Battery-aware dwell.
BASE_MIN_DWELL = timedelta(minutes=15)  # scheduler.py:28 MIN_DWELL
LOW_BATTERY = 30  # scheduler.py:29
RUNTIME_FLOOR_DAYS = 14.0
MAX_DWELL = timedelta(hours=24)


@dataclass(frozen=True, slots=True)
class Vendor:
    """Vendor reference for one generation. Every number has its source."""

    generation: str
    capacity_mah: str
    claim_days: float
    claim_condition: str
    source: str


VENDOR = {
    "gen1": Vendor(
        generation="gen1",
        capacity_mah="2000",
        claim_days=730.0,  # "up to 2 years"
        claim_condition="one image change per week",
        source="https://support.switch-bot.com/hc/en-us/articles/36276097108247",
    ),
    "gen2": Vendor(
        generation="gen2",
        capacity_mah="5000 (7.1 inch) or 20000 (13.3 and 31.5 inch)",
        claim_days=1095.0,  # "up to 3 years"
        claim_condition="one refresh per day, theoretical calculation",
        source="https://www.switch-bot.com/products/switchbot-ai-art-frame-2",
    ),
}


def generation(model_code: str | None) -> str | None:
    """Map an OpenAPI model code to gen1 or gen2.

    Source: https://github.com/OpenWonderLabs/SwitchBotAPI README.md lines 615 and 625
    (W8402000/10/20 AI Art Frame, W8502000/10/20 AI Art Frame 2).
    """
    if not model_code:
        return None
    if model_code.startswith("W84"):
        return "gen1"
    if model_code.startswith("W85"):
        return "gen2"
    return None


class Status(StrEnum):
    ESTIMATE = "estimate"
    LOWER_BOUND = "lower_bound"
    COLLECTING = "collecting"
    RISING = "rising"
    NOT_DRAINING = "not_draining"
    STALE = "stale"
    NO_HISTORY = "no_history"


class Reason(StrEnum):
    """Why a lower bound is all there is."""

    FEW_POINTS = "few_points"
    WIDE_RANGE = "wide_range"
    SCHEDULE_CHANGED = "schedule_changed"


@dataclass(frozen=True, slots=True)
class Sample:
    """One battery level.

    `at` is when the level was first seen. `until` is the last poll that still saw it:
    known for readings from the local store, None for recorder rows, which keep only changes.
    """

    at: datetime
    level: int
    until: datetime | None = None


@dataclass(frozen=True, slots=True)
class Split:
    """Idle drain and cost per refresh, in percentage points, with their covariance."""

    idle_per_day: float
    per_refresh: float
    var_idle: float
    var_refresh: float
    cov: float

    def rate(self, refreshes_per_day: float) -> float:
        return self.idle_per_day + self.per_refresh * refreshes_per_day

    def sd(self, refreshes_per_day: float) -> float:
        r = refreshes_per_day
        return math.sqrt(max(0.0, self.var_idle + r * r * self.var_refresh + 2 * r * self.cov))


@dataclass(frozen=True, slots=True)
class Estimate:
    status: Status
    now: datetime
    level: int | None = None
    step: int = 1
    reason: Reason | None = None
    last_charge: datetime | None = None
    charge_from: int | None = None
    charge_to: int | None = None
    window_start: datetime | None = None
    window_days: float = 0.0
    drop_points: int = 0
    drain_per_day: float | None = None
    drain_low: float | None = None
    drain_high: float | None = None
    observed_drain_high: float | None = None
    method: str | None = None
    days: float | None = None
    days_low: float | None = None
    days_high: float | None = None
    refreshes_per_day: float | None = None
    planned_refreshes_per_day: float | None = None
    split: Split | None = None
    capped: bool = False
    capped_low: bool = False
    missing_days: float = 0.0
    missing_points: int = 0
    bound_from: datetime | None = None
    rising_since: datetime | None = None
    rising_from: int | None = None
    stale_days: float = 0.0
    last_seen: datetime | None = None

    def date_at(self, days: float | None) -> datetime | None:
        return None if days is None else self.now + timedelta(days=days)


# ----------------------------------------------------------------- window


def clean(samples: list[Sample]) -> list[Sample]:
    """Sorted, valid readings only. 'unknown', 'unavailable' and the stored 'wn' never get here."""
    return sorted((s for s in samples if 0 <= s.level <= 100), key=lambda s: s.at)


def denoise(samples: list[Sample]) -> list[Sample]:
    """Drop single glitch readings.

    A change of JUMP_POINTS or more at once counts only when a second poll confirms it:
    the store saw the level at two polls (`until` after `at`), or the next reading stays
    within JUMP_CONFIRM_POINTS of it or moves on in the same direction. A jump that is
    the latest reading waits for the next poll. Small steps count at once.
    """
    out: list[Sample] = []
    for i, s in enumerate(samples):
        if not out or abs(s.level - out[-1].level) < JUMP_POINTS:
            out.append(s)
            continue
        if s.until is not None and s.until > s.at:
            out.append(s)
            continue
        up = s.level > out[-1].level
        if i + 1 >= len(samples):
            # The latest reading: a jump waits for the next poll, unless it continues a climb.
            if up and len(out) >= 2 and out[-1].level > out[-2].level:
                out.append(s)
            continue
        nxt = samples[i + 1].level
        if (nxt >= s.level - JUMP_CONFIRM_POINTS) if up else (nxt <= s.level + JUMP_CONFIRM_POINTS):
            out.append(s)
    return out


def step_size(samples: list[Sample]) -> int:
    """The reporting step, the greatest common divisor of all observed changes.

    The API documents an integer 0 to 100 but not its step. With few
    changes this overstates the step, which only widens the range: the safe direction.
    """
    g = 0
    for a, b in itertools.pairwise(samples):
        g = math.gcd(g, abs(b.level - a.level))
    return max(1, g)


def since_last_charge(
    samples: list[Sample], step: int = 1
) -> tuple[list[Sample], datetime | None, int | None]:
    """Readings since the last charge, when that charge was seen and the level it started from.

    A charge is a reading at least max(CHARGE_RISE_POINTS, 2 steps) above the lowest
    level since the current window opened, where a level counts as reached once two
    readings in a row are at or below it. Smaller rises are noise and stay in the window.
    """
    rise = max(CHARGE_RISE_POINTS, 2 * step)
    start = 0
    lowest = floor = samples[0].level
    charged_at = None
    charge_from = None
    climbing = False
    for i, s in enumerate(samples):
        if climbing and s.level >= samples[i - 1].level:
            lowest = floor = s.level  # still the same charge
            continue
        climbing = False
        if s.level >= lowest + rise:
            start, charged_at, charge_from = i, s.at, floor
            lowest = floor = s.level
            climbing = True
            continue
        floor = min(floor, s.level)
        # A low counts once two readings in a row reach it, so one noisy dip is no charge's start.
        if i > start:
            lowest = min(lowest, max(s.level, samples[i - 1].level))
    return samples[start:], charged_at, charge_from


def drain_start(window: list[Sample], charged: bool) -> list[Sample] | None:
    """The readings from the moment the level started to fall, None while no drop yet.

    After a charge or at 100 the level can sit on a plateau (on the cable or just full).
    With the store's `until` the plateau ends at the last poll that saw the peak. A recorder
    row only says when the peak was first seen, so the window starts at the first drop
    instead: counting the plateau as drain time would make the runtime look longer.
    """
    peak, p = window[0].level, 0
    for i in range(1, len(window)):
        if window[i].level < peak:
            break
        peak, p = window[i].level, i
    else:
        return None
    if not (charged or peak >= 100):
        return window[p:]  # no plateau: the level was draining when it was first seen
    top = window[p]
    if top.until is not None:
        return [Sample(top.until, peak, top.until), *window[i:]]
    return window[i:]


def step_events(window: list[Sample]) -> list[tuple[float, int]]:
    """(seconds since start, level) each time the running minimum falls.

    The running minimum ignores rebounds of one or two points.
    """
    t0 = window[0].at
    events = [(0.0, window[0].level)]
    lowest = window[0].level
    for s in window[1:]:
        if s.level < lowest:
            lowest = s.level
            events.append(((s.at - t0).total_seconds(), lowest))
    return events


def rising(accepted: list[Sample], now: datetime, step: int) -> tuple[datetime, int] | None:
    """(since, from level) while the level climbs by a charge's rise and the climb is fresh.

    The API has no charging flag, so this is the only sign of charging.
    """
    if len(accepted) < 2 or now - accepted[-1].at > RISING_FRESH:
        return None
    i = len(accepted) - 1
    while i > 0 and accepted[i - 1].level < accepted[i].level:
        i -= 1
    # The frame's own noise: the largest swing between two of the readings around the climb's start.
    noise = max(
        (
            abs(b.level - a.level)
            for a, b in itertools.pairwise(accepted[max(0, i - NOISE_READINGS + 1) : i + 1])
        ),
        default=0,
    )
    climb = accepted[-1].level - accepted[i].level
    if (
        len(accepted) - i < CHARGE_MIN_READINGS
        or climb < max(CHARGE_RISE_POINTS, 2 * step)
        or climb <= noise
    ):
        return None
    return accepted[i + 1].at, accepted[i].level


# ------------------------------------------------------------------- fits


def theil_sen_drain(events: list[tuple[float, int]]) -> float:
    """Median of pairwise slopes, as points per day (positive means draining)."""
    slopes = [
        (events[i][1] - events[j][1]) / (events[j][0] - events[i][0]) * DAY_SECONDS
        for i in range(len(events))
        for j in range(i + 1, len(events))
        if events[j][0] > events[i][0]
    ]
    return median(slopes)


def part_rates(
    events: list[tuple[float, int]], span_days: float, step: int
) -> tuple[float, float, float, float] | None:
    """Drain of the older two thirds and of the newest third of the window.

    Returns (older, newer, newer_low, newer_high) when each part alone passes the drop gate;
    the newer range carries its own rounding. A changed schedule, a cold room or a faster
    tail shows up as two parts that disagree.
    """
    cut = span_days * 2 / 3
    at_cut = min((lvl for t, lvl in events if t / DAY_SECONDS <= cut), default=events[0][1])
    older, newer = events[0][1] - at_cut, at_cut - events[-1][1]
    if min(older, newer) < MIN_DROP_STEPS * step or cut <= 0:
        return None
    rest = span_days - cut
    return older / cut, newer / rest, (newer - step) / rest, (newer + step) / rest


def _solve(a: list[list[float]], b: list[float]) -> list[float] | None:
    """Gaussian elimination for a small square system. None if singular."""
    n = len(b)
    m = [[*row[:], v] for row, v in zip(a, b, strict=True)]
    for c in range(n):
        p = max(range(c, n), key=lambda r: abs(m[r][c]))
        if abs(m[p][c]) < 1e-12:
            return None
        m[c], m[p] = m[p], m[c]
        for r in range(n):
            if r != c:
                f = m[r][c] / m[c][c]
                m[r] = [x - f * y for x, y in zip(m[r], m[c], strict=True)]
    return [m[i][n] / m[i][i] for i in range(n)]


# Whole-percent readings carry at least the rounding noise of a uniform step: 1 / sqrt(12).
QUANTIZATION_SD = 1 / math.sqrt(12)


def separate(
    events: list[tuple[float, int]], refresh_offsets: list[float], span_days: float, step: int = 1
) -> Split | None:
    """Fit level = c - idle * days - per_refresh * refreshes_so_far (least squares).

    Only when the data can tell the two apart: enough days and steps, and the cost per
    refresh is at least two standard errors above zero. The fit runs on a cumulative,
    running-minimum series whose residuals are correlated, so the variances are inflated
    by (1 + rho) / (1 - rho) with rho the lag-one autocorrelation of the residuals
    (the AR(1) variance factor; an effective sample size correction).
    """
    if span_days < SEPARATE_MIN_DAYS or len(events) < SEPARATE_MIN_STEPS:
        return None
    ts = [t / DAY_SECONDS for t, _ in events]
    ns = [float(sum(1 for r in refresh_offsets if r <= t)) for t, _ in events]
    ys = [float(level) for _, level in events]
    rows = [[1.0, -t, -n] for t, n in zip(ts, ns, strict=True)]
    xtx = [[sum(r[i] * r[j] for r in rows) for j in range(3)] for i in range(3)]
    xty = [sum(r[i] * y for r, y in zip(rows, ys, strict=True)) for i in range(3)]
    sol = _solve(xtx, xty)
    if sol is None:
        return None
    solved = [_solve(xtx, [1.0 if i == k else 0.0 for i in range(3)]) for k in range(3)]
    inverse_cols = [col for col in solved if col is not None]
    if len(inverse_cols) != 3:
        return None
    inv = [[inverse_cols[j][i] for j in range(3)] for i in range(3)]
    res = [
        y - sum(c * x for c, x in zip(sol, r, strict=True)) for r, y in zip(rows, ys, strict=True)
    ]
    dof = max(1, len(ys) - 3)
    sigma = max(math.sqrt(sum(e * e for e in res) / dof), QUANTIZATION_SD * step)
    ss = sum(e * e for e in res)
    rho = sum(a * b for a, b in itertools.pairwise(res)) / ss if ss > 0 else 0.0
    rho = min(max(rho, 0.0), 0.9)
    inflate = (1 + rho) / (1 - rho)
    var = sigma**2 * inflate
    var_idle, var_refresh, cov = var * inv[1][1], var * inv[2][2], var * inv[1][2]
    _, idle, per_refresh = sol
    if var_idle <= 0 or var_refresh <= 0:
        return None  # numerically singular: refreshes are a multiple of time
    if per_refresh < 2 * math.sqrt(var_refresh) or idle < -2 * math.sqrt(var_idle):
        return None
    return Split(max(0.0, idle), per_refresh, var_idle, var_refresh, cov)


def _split_range(
    split: Split, refreshes_per_day: float, drop: int, step: int = 1
) -> tuple[float, float]:
    """Two standard errors around the projected rate, never narrower than the rounding."""
    rate, sd = split.rate(refreshes_per_day), split.sd(refreshes_per_day)
    low = min(max(rate - 2 * sd, 0.0), rate * (drop - step) / drop)
    high = max(rate + 2 * sd, rate * (drop + step) / drop)
    return low, high


# --------------------------------------------------------------- estimate


def _cap(days: float, gen: str | None, level: float) -> tuple[float, bool]:
    """Never show more than the vendor states for the charge that is left.

    The vendor figure is for a full battery, so the ceiling scales with the level.
    """
    if gen in VENDOR:
        ceiling = VENDOR[gen].claim_days * max(0.0, min(level, 100.0)) / 100.0
        if days > ceiling:
            return ceiling, True
    return days, False


def _plan_factor(observed: float | None, planned: float | None) -> float | None:
    """Planned / observed when the plan is a schedule change, else None."""
    if not observed or planned is None:
        return None
    f = planned / observed
    return f if f > PLAN_CHANGE_RATIO or f < 1 / PLAN_CHANGE_RATIO else None


def estimate(
    samples: list[Sample],
    now: datetime,
    *,
    refreshes: list[datetime] | None = None,
    planned_refreshes_per_day: float | None = None,
    gen: str | None = None,
    last_reading_at: datetime | None = None,
) -> Estimate:
    """Estimate the remaining runtime of one frame. Zero cloud requests.

    last_reading_at is the time of the last successful status poll (coordinator),
    because the recorder stores a state only when the value changes.
    """
    samples = clean(samples)
    if not samples:
        return Estimate(Status.NO_HISTORY, now)
    seen = last_reading_at or samples[-1].until or samples[-1].at
    stale = (now - seen).total_seconds() / DAY_SECONDS
    if stale <= STALE_AFTER_DAYS:
        return _estimate(samples, now, refreshes, planned_refreshes_per_day, gen)
    # Hold what the last fresh data said. The cautious end keeps its date, so it counts down;
    # nothing is extrapolated from old data and the trigger does not re-arm on a gap.
    last = _estimate(
        [s for s in samples if s.at <= seen], seen, refreshes, planned_refreshes_per_day, gen
    )
    held = None
    if last.status in (Status.ESTIMATE, Status.LOWER_BOUND) and last.days_low is not None:
        held = max(0.0, last.days_low - stale)
    return Estimate(
        Status.STALE,
        now,
        level=last.level if last.level is not None else samples[-1].level,
        step=last.step,
        last_charge=last.last_charge,
        days_low=held,
        stale_days=stale,
        last_seen=seen,
    )


def _estimate(
    samples: list[Sample],
    now: datetime,
    refreshes: list[datetime] | None,
    planned: float | None,
    gen: str | None,
) -> Estimate:
    accepted = denoise(samples)
    step = step_size(accepted)
    window, charged_at, charge_from = since_last_charge(accepted, step)
    charge_to = max(s.level for s in window) if charged_at is not None else None
    common: dict[str, Any] = dict(
        now=now, step=step, last_charge=charged_at, charge_from=charge_from, charge_to=charge_to
    )

    rise = rising(accepted, now, step)
    if rise is not None:
        return Estimate(
            Status.RISING,
            level=accepted[-1].level,
            rising_since=rise[0],
            rising_from=rise[1],
            **common,
        )

    drain = drain_start(window, charged_at is not None)
    if drain is None:
        span = (now - window[0].at).total_seconds() / DAY_SECONDS
        status = Status.NOT_DRAINING if span >= MIN_SPAN_DAYS else Status.COLLECTING
        # The gates will count from where drain_start puts the window once the level falls:
        # after a charge or at 100 that is the end of the plateau, which is at least the last
        # poll that saw the level (or now, for a recorder row without `until`). Otherwise it
        # is when the latest level was first seen.
        top = window[-1]
        clock = (top.until or now) if charged_at is not None or top.level >= 100 else top.at
        counted = (now - clock).total_seconds() / DAY_SECONDS
        return Estimate(
            status,
            level=window[-1].level,
            window_start=window[0].at,
            window_days=span,
            missing_days=max(0.0, MIN_SPAN_DAYS - counted),
            missing_points=MIN_DROP_STEPS * step,
            bound_from=clock + timedelta(days=LOWER_BOUND_SPAN_DAYS),
            **common,
        )
    t0 = drain[0].at
    events = step_events(drain)
    level = events[-1][1]
    drop = events[0][1] - level
    span = (now - t0).total_seconds() / DAY_SECONDS
    base: dict[str, Any] = dict(
        level=level, window_start=t0, window_days=span, drop_points=drop, **common
    )

    offsets = [(r - t0).total_seconds() for r in (refreshes or []) if t0 <= r <= now]
    observed_rate = len(offsets) / span if refreshes is not None and span > 0 else None
    factor = _plan_factor(observed_rate, planned)
    rates: dict[str, Any] = dict(refreshes_per_day=observed_rate, planned_refreshes_per_day=planned)

    if span < MIN_SPAN_DAYS or drop < MIN_DROP_STEPS * step:
        if span >= LOWER_BOUND_SPAN_DAYS:
            # The true drop is below drop + one step, so the drain is below (drop + step) / span.
            observed_high = (drop + step) / span
            high = observed_high * max(
                1.0, factor or 1.0
            )  # a faster plan: all drain may scale with it
            days_low, capped = _cap(level / high, gen, level)
            return Estimate(
                Status.LOWER_BOUND,
                reason=Reason.FEW_POINTS,
                drain_high=high,
                observed_drain_high=observed_high,
                days_low=days_low,
                capped_low=capped,
                **rates,
                **base,
            )
        return Estimate(
            Status.COLLECTING,
            missing_days=max(0.0, MIN_SPAN_DAYS - span),
            missing_points=max(0, MIN_DROP_STEPS * step - drop),
            bound_from=t0 + timedelta(days=LOWER_BOUND_SPAN_DAYS),
            **base,
        )

    # Rounding: the true drop lies between drop - step and drop + step.
    low, high = (drop - step) / span, (drop + step) / span
    # Rate change: when the older and the newer part of the window disagree with the whole,
    # widen to cover both, the newer one with its own rounding.
    parts = part_rates(events, span, step)
    if parts and not all(low <= r <= high for r in parts[:2]):
        low, high = min(low, parts[0], parts[2]), max(high, parts[0], parts[3])
    observed_high = high
    ts = theil_sen_drain(events)
    central = min(max(ts, low), high)
    method = "theil_sen" if central == ts else "clamped"
    reason = None

    split = separate(events, offsets, span, step) if refreshes is not None else None
    if split is not None and planned is not None and split.rate(planned) > 0:
        low, high = _split_range(split, planned, drop, step)
        central, method = split.rate(planned), "split"
    elif factor is not None:
        # Without a split the truth lies between all drain idle and all drain per refresh.
        low, high = min(low, low * factor), max(high, high * factor)
        reason = Reason.SCHEDULE_CHANGED

    raw_low = level / high
    raw_high = level / low if low > 0 else math.inf
    wide = raw_high / raw_low > MAX_RANGE_RATIO
    days_low, capped_low = _cap(raw_low, gen, level)
    if reason is not None or wide:
        return Estimate(
            Status.LOWER_BOUND,
            reason=reason or Reason.WIDE_RANGE,
            drain_per_day=central,
            drain_low=low,
            drain_high=high,
            observed_drain_high=observed_high,
            method=method,
            days_low=days_low,
            capped_low=capped_low,
            split=split,
            **rates,
            **base,
        )
    days, capped = _cap(level / central, gen, level)
    days_high, _ = _cap(raw_high, gen, level)
    return Estimate(
        Status.ESTIMATE,
        drain_per_day=central,
        drain_low=low,
        drain_high=high,
        observed_drain_high=observed_high,
        method=method,
        days=days,
        days_low=days_low,
        days_high=days_high,
        split=split,
        capped=capped,
        capped_low=capped_low,
        **rates,
        **base,
    )


# ---------------------------------------------------------------- what-if


@dataclass(frozen=True, slots=True)
class WhatIf:
    refreshes_per_day: float
    days_low: float
    days_high: float | None  # None: only the cautious end is honest
    method: str  # "split", "bounds" or "observed" (the schedule as it ran)
    capped: bool


def what_if(est: Estimate, refreshes_per_day: float, gen: str | None = None) -> WhatIf | None:
    """Runtime for a different schedule, or None when the estimate cannot say."""
    if est.level is None or est.observed_drain_high is None or est.status is Status.STALE:
        return None
    if est.split is not None:
        if est.split.rate(refreshes_per_day) <= 0:
            return None
        low_rate, high_rate = _split_range(est.split, refreshes_per_day, est.drop_points, est.step)
        d_low, c1 = _cap(est.level / high_rate, gen, est.level)
        raw_high = est.level / low_rate if low_rate > 0 else math.inf
        if raw_high / (est.level / high_rate) > MAX_RANGE_RATIO:
            return WhatIf(refreshes_per_day, d_low, None, "split", c1)
        d_high, c2 = _cap(raw_high, gen, est.level)
        return WhatIf(refreshes_per_day, d_low, d_high, "split", c1 or c2)
    observed = est.refreshes_per_day
    if not observed:
        return None
    factor = refreshes_per_day / observed
    plain = _plan_factor(observed, refreshes_per_day) is None
    if est.status is Status.ESTIMATE and est.days_low is not None and plain:
        return WhatIf(refreshes_per_day, est.days_low, est.days_high, "observed", est.capped)
    # Without a split only the cautious end is honest: for a faster schedule all drain may
    # scale with the refreshes, for a slower one the runtime is at least what it is now.
    d_low, capped = _cap(est.level / (est.observed_drain_high * max(1.0, factor)), gen, est.level)
    return WhatIf(refreshes_per_day, d_low, None, "bounds", capped)


# ------------------------------------------------------------- sleep gain

# A gain under one day is noise next to a forecast in weeks or months: say nothing.
MIN_GAIN_DAYS = 1.0
ANGLES = 72
RINGS = 6


@dataclass(frozen=True, slots=True)
class Gain:
    planned_with: float  # refreshes per day with sleep, week average
    planned_without: float  # the same scan with sleep ignored
    days_low: float
    days_high: float | None  # None: only the cautious end is honest
    capped: bool


def _runtime(level: float, rate: float, cap: float | None) -> float:
    days = math.inf if rate <= 0 else level / rate
    return min(days, cap) if cap is not None else days


def sleep_gain(
    est: Estimate, planned_with: float, planned_without: float, gen: str | None
) -> Gain | None:
    """Runtime gained by sleep, or None when the forecast cannot say.

    Not what_if(with) minus what_if(without): both runtimes depend on the same two fitted
    numbers (idle drain, cost per refresh), so the gain is a function of that pair. Its bound
    is the smallest and largest gain over the pair's two-standard-error ellipse, widened by the
    forecast's own rounding range and capped at the vendor claim. Only with a split:
    without one the forecast promises nothing for a slower plan, so neither do we.
    """
    if est.status is not Status.ESTIMATE or est.split is None or est.level is None:
        return None
    saved = planned_without - planned_with
    if saved <= 0:
        return None
    sp = est.split
    cap = VENDOR[gen].claim_days if gen in VENDOR else None
    # Cholesky of the covariance, to walk the ellipse.
    a = math.sqrt(sp.var_idle)
    b = sp.cov / a
    c = math.sqrt(max(0.0, sp.var_refresh - b * b))
    gains: list[float] = []
    unbounded = False
    for ring in range(RINGS + 1):
        radius = 2.0 * ring / RINGS
        for k in range(ANGLES if ring else 1):
            t = 2 * math.pi * k / ANGLES
            u, v = radius * math.cos(t), radius * math.sin(t)
            idle = max(0.0, sp.idle_per_day + a * u)
            per = sp.per_refresh + b * u + c * v
            if per <= 0:
                gains.append(0.0)  # inside the ellipse a refresh may cost nothing: no gain
                continue
            r_with = idle + per * planned_with
            if r_with <= 0:
                unbounded = True
                continue
            gains.append(
                _runtime(est.level, r_with, cap)
                - _runtime(est.level, idle + per * planned_without, cap)
            )
    # The level is a whole percent: widen by the same rounding range as the forecast.
    step = est.step
    drop = max(est.drop_points, step + 1)
    low = min(gains) * (drop - step) / drop
    high = None if unbounded else max(gains) * (drop + step) / drop
    if low < MIN_GAIN_DAYS:
        return None
    if high is not None and high / low > MAX_RANGE_RATIO:
        high = None
    capped = cap is not None and _runtime(est.level, sp.rate(planned_with), None) > cap
    return Gain(planned_with, planned_without, low, high, capped)


# ------------------------------------------------------------------ dwell


def min_dwell(est: Estimate, battery: int | None, configured_per_day: float | None) -> timedelta:
    """Battery-aware minimum dwell.

    The existing rule (scheduler.py:343-345) stays the floor: 15 min, 30 min below 30 %.
    Only with a split may the estimate lengthen it, so the cautious end reaches
    RUNTIME_FLOOR_DAYS. It is computed from the rotation as configured, never from the
    plan the scheduler runs after the dwell: that plan already honours the dwell, and the
    dwell would switch itself off on the next recompute.
    """
    base = BASE_MIN_DWELL * (2 if battery is not None and battery < LOW_BATTERY else 1)
    split, level = est.split, est.level
    if split is None or level is None or not configured_per_day or est.status is Status.STALE:
        return base
    allowed = level / RUNTIME_FLOOR_DAYS
    if _split_range(split, configured_per_day, est.drop_points, est.step)[1] <= allowed:
        return base
    for candidate in range(math.ceil(configured_per_day) - 1, 0, -1):
        if _split_range(split, candidate, est.drop_points, est.step)[1] <= allowed:
            return min(MAX_DWELL, max(base, timedelta(days=1) / candidate))
    return MAX_DWELL
