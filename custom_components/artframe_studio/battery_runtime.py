# ruff: noqa: PLR0915
"""How long a frame battery will last.

Pure Python, no Home Assistant imports. Inputs are the battery readings of one
frame (local store first, recorder as backfill), the image changes of that frame
and optionally the refreshes per day the schedule plans. Output is an Estimate
with a status, a range in days and the dates behind it.

Nothing here makes a network request.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import math
from typing import Any

from .battery_fit import (
    MIN_DROP_STEPS,
    part_rates,
    plan_factor,
    separate,
    split_range,
    theil_sen_drain,
)
from .battery_model import (
    DAY_SECONDS,
    MAX_RANGE_RATIO,
    Estimate,
    Reason,
    Sample,
    Status,
    cap_to_claim,
)
from .battery_sag import rested
from .battery_window import (
    clean,
    denoise,
    drain_start,
    rising,
    since_last_charge,
    step_events,
    step_size,
)

# Gates. A range is shown only when all hold.
MIN_SPAN_DAYS = 3.0
LOWER_BOUND_SPAN_DAYS = 14.0
# No successful status poll for this long: hold the cautious end instead of extrapolating.
STALE_AFTER_DAYS = 2.0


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
    readings, sag = rested(accepted, now)
    window, charged_at, charge_from = since_last_charge(readings, step, sag)
    charge_to = max(s.level for s in window) if charged_at is not None else None
    common: dict[str, Any] = dict(
        now=now, step=step, last_charge=charged_at, charge_from=charge_from, charge_to=charge_to
    )

    rise = rising(accepted, now, step, sag)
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
    factor = plan_factor(observed_rate, planned)
    rates: dict[str, Any] = dict(refreshes_per_day=observed_rate, planned_refreshes_per_day=planned)

    if span < MIN_SPAN_DAYS or drop < MIN_DROP_STEPS * step:
        if span >= LOWER_BOUND_SPAN_DAYS:
            # The true drop is below drop + one step, so the drain is below (drop + step) / span.
            observed_high = (drop + step) / span
            high = observed_high * max(
                1.0, factor or 1.0
            )  # a faster plan: all drain may scale with it
            days_low, capped = cap_to_claim(level / high, gen, level)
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
        low, high = split_range(split, planned, drop, step)
        central, method = split.rate(planned), "split"
    elif factor is not None:
        # Without a split the truth lies between all drain idle and all drain per refresh.
        low, high = min(low, low * factor), max(high, high * factor)
        reason = Reason.SCHEDULE_CHANGED

    raw_low = level / high
    raw_high = level / low if low > 0 else math.inf
    wide = raw_low > 0 and raw_high / raw_low > MAX_RANGE_RATIO  # an empty battery has no range
    days_low, capped_low = cap_to_claim(raw_low, gen, level)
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
    days, capped = cap_to_claim(level / central, gen, level)
    days_high, _ = cap_to_claim(raw_high, gen, level)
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
