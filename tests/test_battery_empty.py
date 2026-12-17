"""A confirmed reading of 0 % must give a defined runtime, never a division by zero."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import unittest

from custom_components.artframe_studio.battery_model import Sample, Status
from custom_components.artframe_studio.battery_runtime import estimate
from custom_components.artframe_studio.battery_what_if import (
    MAX_DWELL,
    min_dwell,
    sleep_gain,
    what_if,
)

from .battery_synthetic import simulate

T0 = datetime(2026, 12, 1, 8, 0, tzinfo=UTC)


def days(n: float) -> datetime:
    return T0 + timedelta(days=n)


def drained_to_zero() -> list[Sample]:
    """30 % down to 1 % over three weeks, then 0 % reported by two polls."""
    s = [Sample(days(0.7 * i), 30 - i) for i in range(30)]
    return [*s, Sample(days(21), 0), Sample(days(21.2), 0)]


class EmptyBattery(unittest.TestCase):
    def test_confirmed_empty_battery_estimates_zero_days(self):
        est = estimate(drained_to_zero(), days(21.5))
        self.assertIs(est.status, Status.ESTIMATE)
        self.assertEqual((est.level, est.days_low, est.days_high), (0, 0.0, 0.0))

    def test_stale_empty_battery_keeps_estimating(self):
        est = estimate(drained_to_zero(), days(30), last_reading_at=days(22))
        self.assertIs(est.status, Status.STALE)
        self.assertEqual(est.days_low, 0.0)

    def test_what_if_sleep_gain_and_dwell_hold_at_an_empty_battery(self):
        s, r = simulate(
            T0,
            8,
            start_level=8,
            idle_per_day=0.4,
            per_refresh=0.05,
            refreshes_per_day=lambda d: 96 if d % 2 == 0 else 24,
        )
        s += [Sample(days(8.5), 0), Sample(days(8.6), 0)]
        est = estimate(s, days(8.7), refreshes=r, planned_refreshes_per_day=48, gen="gen1")
        self.assertEqual(est.level, 0)
        self.assertIsNotNone(est.split)
        self.assertEqual(what_if(est, 48).days_low, 0.0)
        self.assertIsNone(sleep_gain(est, 24, 48, "gen1"))
        self.assertEqual(min_dwell(est, 0, 96), MAX_DWELL)
