"""Usage snapshot and stored state of the request limiter."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util

from .limiter_budget import (
    ACCOUNT_DAILY_LIMIT,
    INTERVAL_ACTIVE,
    INTERVAL_TIGHT,
    RATE_WINDOW,
    WARNING_PERCENT,
)

if TYPE_CHECKING:
    from .limiter import RequestLimiter


def _projection(limiter: RequestLimiter, used: int, now: datetime, midnight_next: datetime) -> int:
    """Extrapolate to midnight with the last hour's rate, else the day's average."""
    start = dt_util.start_of_local_day(now)
    elapsed = (now - start).total_seconds()
    utc_now = dt_util.utcnow()
    while limiter._recent and utc_now - limiter._recent[0] > RATE_WINDOW:
        limiter._recent.popleft()
    remaining = (midnight_next - now).total_seconds()
    if elapsed < RATE_WINDOW.total_seconds() or utc_now - limiter._tracking_since < RATE_WINDOW:
        rate = used / max(elapsed, 1.0)
    else:
        rate = len(limiter._recent) / RATE_WINDOW.total_seconds()
    return used + int(rate * remaining)


def build_usage_snapshot(limiter: RequestLimiter) -> dict[str, Any]:
    """Return the usage object the panel shows."""
    limiter._roll()
    now = dt_util.now()
    used = limiter._used
    midnight_next = dt_util.start_of_local_day(now.date() + timedelta(days=1))
    interval = limiter.idle_interval()
    if interval == INTERVAL_TIGHT:
        tier = "tight"
    elif interval == INTERVAL_ACTIVE:
        tier = "active"
    else:
        tier = "calm"
    blocked = limiter.blocked_for() is not None
    if blocked:
        state = "blocked"
    elif used >= limiter._share - limiter._reserve:
        state = "exhausted"
    elif used * 100 >= WARNING_PERCENT * limiter._share:
        state = "warning"
    else:
        state = "ok"
    return {
        "day": now.date().isoformat(),
        "share": limiter._share,
        "reserve": limiter._reserve,
        "account_limit": ACCOUNT_DAILY_LIMIT,
        "used": used,
        "by_kind": dict(limiter._by_kind),
        "app_calls": limiter._app_calls,
        "hourly": list(limiter._hourly),
        "by_device": dict(limiter._by_device),
        "history": [dict(h) for h in limiter._history],
        "projected_until_midnight": _projection(limiter, used, now, midnight_next),
        "poll_interval_seconds": int(interval.total_seconds()),
        "poll_tier": tier,
        "resets_at": midnight_next.isoformat(),
        "state": state,
        "blocked_until": (
            limiter._blocked_until.isoformat() if blocked and limiter._blocked_until else None
        ),
        "last_request_at": (
            limiter._last_request_at.isoformat() if limiter._last_request_at else None
        ),
    }


def stored_state(limiter: RequestLimiter) -> dict[str, Any]:
    """Return what the limiter persists."""
    return {
        "day": dt_util.now().date().isoformat(),
        "used": limiter._used,
        "share": limiter._share,
        "by_kind": dict(limiter._by_kind),
        "app_calls": limiter._app_calls,
        "hourly": list(limiter._hourly),
        "by_device": dict(limiter._by_device),
        "history": list(limiter._history),
        "last_request_at": (
            limiter._last_request_at.isoformat() if limiter._last_request_at else None
        ),
        "last_success": {k: v.isoformat() for k, v in limiter._successes.items()},
        "first_401_at": limiter._first_401_at.isoformat() if limiter._first_401_at else None,
        "blocked_until": limiter._blocked_until.isoformat() if limiter._blocked_until else None,
        "refusals": limiter._refusals,
    }


def read_block_state(limiter: RequestLimiter, data: dict[str, Any]) -> None:
    """Read the success stamps and an upstream block; they survive the day roll."""
    successes = data.get("last_success")
    if isinstance(successes, dict):
        for account, stamp in successes.items():
            parsed = dt_util.parse_datetime(str(stamp))
            if parsed is not None:
                limiter._successes[str(account)] = parsed
    for attr, key in (("_first_401_at", "first_401_at"), ("_blocked_until", "blocked_until")):
        raw = data.get(key)
        setattr(limiter, attr, dt_util.parse_datetime(str(raw)) if raw else None)
    limiter._refusals = int(data.get("refusals", 0) or 0)
