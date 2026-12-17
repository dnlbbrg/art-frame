"""Drain fits of the forecast: robust slope, the older and newer part, idle drain per refresh.

Pure Python, no Home Assistant imports.
"""

from __future__ import annotations

import itertools
import math
from statistics import median

from .battery_model import DAY_SECONDS, Split

# Gates. A range is shown only when all hold.
MIN_DROP_STEPS = 4  # in reporting steps: 4 points when the frame reports whole percent
# A plan this much faster or slower than the observed rate is a schedule change.
PLAN_CHANGE_RATIO = 1.25
# Separating idle drain from cost per refresh.
SEPARATE_MIN_DAYS = 7.0
SEPARATE_MIN_STEPS = 8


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


def split_range(
    split: Split, refreshes_per_day: float, drop: int, step: int = 1
) -> tuple[float, float]:
    """Two standard errors around the projected rate, never narrower than the rounding."""
    rate, sd = split.rate(refreshes_per_day), split.sd(refreshes_per_day)
    low = min(max(rate - 2 * sd, 0.0), rate * (drop - step) / drop)
    high = max(rate + 2 * sd, rate * (drop + step) / drop)
    return low, high


def plan_factor(observed: float | None, planned: float | None) -> float | None:
    """Planned / observed when the plan is a schedule change, else None."""
    if not observed or planned is None:
        return None
    f = planned / observed
    return f if f > PLAN_CHANGE_RATIO or f < 1 / PLAN_CHANGE_RATIO else None
