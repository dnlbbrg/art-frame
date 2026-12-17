# ruff: noqa: D101, D102
"""Types and vendor figures of the battery runtime forecast.

Pure Python, no Home Assistant imports.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
import math

DAY_SECONDS = 86400.0
# A range wider than this (high / low) reads like a shrug: only the cautious end is shown.
MAX_RANGE_RATIO = 2.0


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


def cap_to_claim(days: float, gen: str | None, level: float) -> tuple[float, bool]:
    """Never show more than the vendor states for the charge that is left.

    The vendor figure is for a full battery, so the ceiling scales with the level.
    """
    if gen in VENDOR:
        ceiling = VENDOR[gen].claim_days * max(0.0, min(level, 100.0)) / 100.0
        if days > ceiling:
            return ceiling, True
    return days, False
