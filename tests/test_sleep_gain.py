"""Tests for the battery gain sleep adds (battery_runtime.sleep_gain)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import unittest

from custom_components.artframe_studio.battery_runtime import estimate
from custom_components.artframe_studio.battery_what_if import Gain, sleep_gain, what_if

from .battery_copy_text import span
from .battery_synthetic import simulate

T0 = datetime(2026, 11, 23, 8, 0, tzinfo=UTC)


def gain_text(g: Gain, lang: str = "de") -> str:
    """'Damit reicht der Akku nach bisherigen Messungen 2 bis 3 Wochen länger.'

    The panel writes this sentence from the gain; the test keeps the wording honest.
    """
    amount = span(g.days_low, g.days_high, lang)
    if lang == "de":
        return f"Damit reicht der Akku nach bisherigen Messungen {amount} länger."
    return f"Based on measurements so far, this makes the battery last {amount} longer."


def split_estimate(planned: float = 12, idle: float = 0.4, per: float = 0.05):
    # Busy and quiet stretches, so the forecast can separate idle drain from refresh cost.
    s, r = simulate(
        T0,
        18,
        start_level=80,
        idle_per_day=idle,
        per_refresh=per,
        refreshes_per_day=lambda day: 36 if day % 6 < 3 else 12,
    )
    return estimate(
        s, T0 + timedelta(days=18), refreshes=r, planned_refreshes_per_day=planned, gen="gen1"
    )


class SleepGain(unittest.TestCase):
    def test_example_has_a_split(self) -> None:
        self.assertIsNotNone(split_estimate().split)

    def test_bound_contains_the_true_gain(self) -> None:
        est = split_estimate()
        g = sleep_gain(est, 8, 12, "gen1")
        self.assertIsNotNone(g)
        truth = est.level / (0.4 + 0.05 * 8) - est.level / (0.4 + 0.05 * 12)
        self.assertLessEqual(g.days_low, truth)
        if g.days_high is not None:
            self.assertGreaterEqual(g.days_high, truth)

    def test_bound_is_not_the_difference_of_range_ends(self) -> None:
        # Subtracting low from low and high from high is what the critics rejected.
        est = split_estimate()
        g = sleep_gain(est, 8, 12, "gen1")
        w, wo = what_if(est, 8, "gen1"), what_if(est, 12, "gen1")
        naive_low = w.days_low - wo.days_low
        self.assertNotAlmostEqual(g.days_low, naive_low, places=3)

    def test_no_split_no_gain(self) -> None:
        s, r = simulate(
            T0, 6, start_level=100, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24
        )
        est = estimate(
            s, T0 + timedelta(days=6), refreshes=r, planned_refreshes_per_day=24, gen="gen1"
        )
        self.assertIsNone(est.split)
        self.assertIsNone(sleep_gain(est, 16, 24, "gen1"))

    def test_nothing_skipped_no_gain(self) -> None:
        self.assertIsNone(sleep_gain(split_estimate(), 12, 12, "gen1"))

    def test_tiny_saving_says_nothing(self) -> None:
        self.assertIsNone(sleep_gain(split_estimate(), 11.9, 12, "gen1"))

    def test_more_skipped_gains_more(self) -> None:
        est = split_estimate()
        self.assertGreater(
            sleep_gain(est, 4, 12, "gen1").days_low, sleep_gain(est, 8, 12, "gen1").days_low
        )

    def test_copy_has_no_dash_and_reads_longer(self) -> None:
        g = sleep_gain(split_estimate(), 8, 12, "gen1")
        de, en = gain_text(g, "de"), gain_text(g, "en")
        self.assertIn("länger", de)
        self.assertNotRegex(de + en, "[\u2013\u2014]")
        self.assertNotRegex(de, r",\s*und\b")
