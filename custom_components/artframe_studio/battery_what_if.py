# ruff: noqa: D101
"""What a different schedule or sleep does to the forecast, and the dwell the battery needs.

Pure Python, no Home Assistant imports.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
import math

from .battery_fit import plan_factor, split_range
from .battery_model import MAX_RANGE_RATIO, VENDOR, Estimate, Status, cap_to_claim

# A gain under one day is noise next to a forecast in weeks or months: say nothing.
MIN_GAIN_DAYS = 1.0
ANGLES = 72
RINGS = 6
# Battery-aware dwell.
BASE_MIN_DWELL = timedelta(minutes=15)
LOW_BATTERY = 30
RUNTIME_FLOOR_DAYS = 14.0
MAX_DWELL = timedelta(hours=24)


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
        low_rate, high_rate = split_range(est.split, refreshes_per_day, est.drop_points, est.step)
        d_low, c1 = cap_to_claim(est.level / high_rate, gen, est.level)
        raw_high = est.level / low_rate if low_rate > 0 else math.inf
        if est.level > 0 and raw_high / (est.level / high_rate) > MAX_RANGE_RATIO:
            return WhatIf(refreshes_per_day, d_low, None, "split", c1)
        d_high, c2 = cap_to_claim(raw_high, gen, est.level)
        return WhatIf(refreshes_per_day, d_low, d_high, "split", c1 or c2)
    observed = est.refreshes_per_day
    if not observed:
        return None
    factor = refreshes_per_day / observed
    plain = plan_factor(observed, refreshes_per_day) is None
    if est.status is Status.ESTIMATE and est.days_low is not None and plain:
        return WhatIf(refreshes_per_day, est.days_low, est.days_high, "observed", est.capped)
    # Without a split only the cautious end is honest: for a faster schedule all drain may
    # scale with the refreshes, for a slower one the runtime is at least what it is now.
    d_low, capped = cap_to_claim(
        est.level / (est.observed_drain_high * max(1.0, factor)), gen, est.level
    )
    return WhatIf(refreshes_per_day, d_low, None, "bounds", capped)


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


def min_dwell(est: Estimate, battery: int | None, configured_per_day: float | None) -> timedelta:
    """Battery-aware minimum dwell.

    The base rule stays the floor: 15 min, 30 min below 30 %.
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
    if split_range(split, configured_per_day, est.drop_points, est.step)[1] <= allowed:
        return base
    for candidate in range(math.ceil(configured_per_day) - 1, 0, -1):
        if split_range(split, candidate, est.drop_points, est.step)[1] <= allowed:
            return min(MAX_DWELL, max(base, timedelta(days=1) / candidate))
    return MAX_DWELL
