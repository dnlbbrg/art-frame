# ruff: noqa: B023, E501, PLC0415, RUF001, RUF005
"""Tests for the battery runtime model, ported with the reference model."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import json
import math
from pathlib import Path
import unittest

from custom_components.artframe_studio.battery_model import (
    VENDOR,
    Estimate,
    Reason,
    Sample,
    Status,
    generation,
)
from custom_components.artframe_studio.battery_runtime import estimate
from custom_components.artframe_studio.battery_what_if import (
    BASE_MIN_DWELL,
    MAX_DWELL,
    min_dwell,
    what_if,
)
from custom_components.artframe_studio.battery_window import denoise, since_last_charge, step_events

from .battery_copy_text import NB, basis, charge_note, headline, short, span, when, when_floor
from .battery_synthetic import simulate

T0 = datetime(2026, 12, 1, 8, 0, tzinfo=UTC)


def days(n: float) -> datetime:
    return T0 + timedelta(days=n)


def split_history(plan: float):
    """Model example F: 45 % at the start, alternating 96 and 24 changes a day, 8 days."""
    s, r = simulate(
        T0,
        8,
        start_level=45,
        idle_per_day=0.4,
        per_refresh=0.05,
        refreshes_per_day=lambda d: 96 if d % 2 == 0 else 24,
    )
    return estimate(s, days(8), refreshes=r, planned_refreshes_per_day=plan, gen="gen1")


class Gates(unittest.TestCase):
    def test_no_history(self):
        self.assertIs(estimate([], days(1)).status, Status.NO_HISTORY)

    def test_invalid_readings_are_dropped(self):
        self.assertIs(
            estimate([Sample(T0, -1), Sample(days(1), 101)], days(1)).status, Status.NO_HISTORY
        )

    def test_too_short_lists_what_is_missing(self):
        s, r = simulate(T0, 2, idle_per_day=0.5, per_refresh=0.02, refreshes_per_day=24, store=True)
        est = estimate(s, days(2), refreshes=r)
        self.assertIs(est.status, Status.COLLECTING)
        self.assertAlmostEqual(est.missing_days, 3 - est.window_days, places=6)
        self.assertGreater(est.missing_points, 0)

    def test_long_but_too_little_drop_gives_only_a_lower_bound(self):
        s, r = simulate(
            T0, 15, start_level=88, idle_per_day=0.05, per_refresh=0.02, refreshes_per_day=1
        )
        est = estimate(s, days(15), refreshes=r, gen="gen2", last_reading_at=days(15))
        self.assertIs(est.status, Status.LOWER_BOUND)
        self.assertIs(est.reason, Reason.FEW_POINTS)
        self.assertIsNone(est.days)
        self.assertLess(est.days_low, est.level / 0.07)  # true drain 0.07 per day

    def test_zero_drop_is_not_draining_never_a_lower_bound(self):
        s = [Sample(T0, 100, days(20))]
        est = estimate(s, days(20), last_reading_at=days(20))
        self.assertIs(est.status, Status.NOT_DRAINING)
        self.assertIsNone(est.days_low)

    def test_full_after_a_charge_counts_the_gates_from_the_plateau_end(self):
        # Charged yesterday, full since: the window will start where the plateau ends, so
        # the three days and the first lower bound count from the last poll, not the charge.
        rise = [Sample(days(i * 0.1), 40 + 20 * i) for i in range(4)]
        full = [Sample(days(0.4), 100, days(1.4))]
        est = estimate(rise + full, days(1.5), gen="gen2", last_reading_at=days(1.4))
        self.assertIs(est.status, Status.COLLECTING)
        self.assertAlmostEqual(est.missing_days, 2.9, places=6)
        self.assertEqual(est.bound_from, days(15.4))

    def test_stale_when_coordinator_has_no_fresh_poll(self):
        s, _ = simulate(T0, 6, idle_per_day=1.0, per_refresh=0.0, refreshes_per_day=0)
        self.assertIs(estimate(s, days(6), last_reading_at=days(3)).status, Status.STALE)

    def test_unchanged_value_is_not_stale_when_polls_continue(self):
        s = [Sample(T0, 90), Sample(days(16), 89)]
        self.assertIsNot(estimate(s, days(20), last_reading_at=days(20)).status, Status.STALE)

    def test_stale_holds_the_cautious_end_and_counts_it_down(self):
        s, _ = simulate(T0, 8, idle_per_day=1.0, per_refresh=0.0, refreshes_per_day=0, store=True)
        fresh = estimate(s, days(8), last_reading_at=days(8))
        stale = estimate(s, days(11), last_reading_at=days(8))
        self.assertIs(stale.status, Status.STALE)
        self.assertAlmostEqual(stale.days_low, fresh.days_low - 3, places=6)
        self.assertEqual(stale.date_at(stale.days_low), fresh.date_at(fresh.days_low))


class Window(unittest.TestCase):
    def test_rebound_of_one_point_is_not_a_charge(self):
        s = [
            Sample(days(0), 90),
            Sample(days(1), 88),
            Sample(days(1.2), 89),
            Sample(days(3), 85),
            Sample(days(4), 84),
        ]
        window, charged, _ = since_last_charge(s)
        self.assertIsNone(charged)
        self.assertEqual([lvl for _, lvl in step_events(window)], [90, 88, 85, 84])

    def test_charge_resets_the_window(self):
        before = [Sample(days(i), 60 - 2 * i) for i in range(5)]
        charge = [Sample(days(4.1), 70), Sample(days(4.15), 90), Sample(days(4.2), 100, days(4.3))]
        after = [Sample(days(4.3 + i), 100 - i) for i in range(1, 7)]
        est = estimate(before + charge + after, days(10.3))
        self.assertEqual(est.last_charge, days(4.1))  # the first reading of the climb
        self.assertEqual((est.charge_from, est.charge_to), (52, 100))
        self.assertEqual(est.window_start, days(4.3))  # the store's last poll at the peak
        self.assertIs(est.status, Status.ESTIMATE)
        self.assertAlmostEqual(est.drain_per_day, 1.0, places=1)

    def test_slow_charge_in_single_steps_is_detected(self):
        s = [Sample(days(0), 50)] + [Sample(days(1 + 0.01 * k), 50 + k) for k in range(1, 6)]
        _, charged, _ = since_last_charge(s)
        self.assertEqual(charged, days(1.03))

    def test_plateau_from_the_recorder_does_not_count_as_drain(self):
        # 7 days on the cable at 100 (the recorder keeps only the first 100), then 8 points in 6 days.
        s1 = [Sample(days(0), 60), Sample(days(0.05), 80), Sample(days(0.1), 100)]
        s2, _ = simulate(days(7.1), 6, idle_per_day=8 / 6, per_refresh=0, refreshes_per_day=0)
        est = estimate(s1 + s2[1:], days(13.1), gen="gen1")
        truth = est.level / (8 / 6)
        self.assertIs(est.status, Status.ESTIMATE)
        self.assertLessEqual(est.days_low, truth)
        self.assertGreaterEqual(est.days_high, truth)
        self.assertLess(est.days_high, 100)  # before the fix: 133 to 171

    def test_single_low_reading_is_held_until_a_second_poll(self):
        s, _ = simulate(T0, 6, idle_per_day=1.0, per_refresh=0, refreshes_per_day=0)
        est = estimate(s + [Sample(days(6.01), 0)], days(6.02))
        self.assertIs(est.status, Status.ESTIMATE)
        self.assertEqual(est.level, s[-1].level)
        self.assertGreater(est.days_low, 30)

    def test_dip_and_recovery_is_not_a_charge(self):
        s = [
            Sample(days(0), 85),
            Sample(days(1), 84),
            Sample(days(2), 80),
            Sample(days(2.01), 84),
            Sample(days(5), 83),
        ]
        est = estimate(s, days(5))
        self.assertIsNone(est.last_charge)
        self.assertEqual([x.level for x in denoise(s)], [85, 84, 84, 83])

    def test_upward_glitch_is_not_a_charge(self):
        s = [
            Sample(days(0), 80),
            Sample(days(1), 79),
            Sample(days(1.5), 95),
            Sample(days(1.51), 79),
            Sample(days(4), 75),
        ]
        self.assertIsNone(estimate(s, days(4)).last_charge)

    def test_rising_level_is_reported_not_claimed(self):
        s, _ = simulate(T0, 4, start_level=40, idle_per_day=1.0, per_refresh=0, refreshes_per_day=0)
        up = [Sample(days(4) + timedelta(minutes=15 * k), 36 + 6 * k) for k in range(1, 5)]
        est = estimate(s + up, up[-1].at + timedelta(minutes=5))
        self.assertIs(est.status, Status.RISING)
        self.assertEqual((est.rising_from, est.level), (36, 60))
        self.assertEqual(est.rising_since, up[0].at)

    def test_wake_jitter_is_not_a_charge(self):
        # A Gen 1 frame without a charger: its reading jitters by a few points around its wakes.
        t = datetime(2026, 12, 13, 16, 2, tzinfo=UTC)
        s = [
            Sample(t, 43, t),
            Sample(t + timedelta(minutes=15), 46, t + timedelta(minutes=15)),
            Sample(t + timedelta(minutes=30), 40, t + timedelta(minutes=46, seconds=30)),
            Sample(t + timedelta(minutes=46, seconds=51), 46, t + timedelta(minutes=48)),
        ]
        est = estimate(s, t + timedelta(minutes=49), gen="gen1")
        self.assertIsNot(est.status, Status.RISING)

    def test_an_old_discharge_step_does_not_hide_a_real_charge(self):
        t = datetime(2026, 12, 13, 8, 0, tzinfo=UTC)
        levels = [90, 55, 54, 54, 53, 53, 54, 57, 61]
        s = [
            Sample(t + timedelta(minutes=15 * k), v, t + timedelta(minutes=15 * k + 1))
            for k, v in enumerate(levels)
        ]
        est = estimate(s, s[-1].at + timedelta(minutes=5), gen="gen1")
        self.assertIs(est.status, Status.RISING)
        self.assertEqual((est.rising_from, est.level), (53, 61))

    def test_a_steady_climb_to_full_is_a_charge(self):
        t = datetime(2026, 12, 13, 16, 2, tzinfo=UTC)
        levels = [43, 46, 40, 46, 52, 59, 67, 76, 86, 100]
        s = [
            Sample(t + timedelta(minutes=15 * k), v, t + timedelta(minutes=15 * k + 1))
            for k, v in enumerate(levels)
        ]
        est = estimate(s, s[-1].at + timedelta(minutes=5), gen="gen1")
        self.assertIs(est.status, Status.RISING)
        self.assertEqual((est.rising_from, est.level), (40, 100))

    def test_coarse_reporting_steps_widen_the_rounding(self):
        s = [
            Sample(days(0), 100, days(0.1)),
            Sample(days(5), 95, days(10)),
            Sample(days(10.1), 95, days(15)),
        ]
        est = estimate(s, days(15), gen="gen2", last_reading_at=days(15))
        self.assertEqual(est.step, 5)
        self.assertIs(est.status, Status.LOWER_BOUND)
        # drop 5 in steps of 5: the true drop is below 10, not below 6
        self.assertAlmostEqual(est.drain_high, 10 / (15 - 0.1), places=6)


class Estimates(unittest.TestCase):
    def test_range_contains_true_runtime(self):
        for idle, per, rate in [(0.3, 0.04, 24), (1.0, 0.0, 0), (0.1, 0.05, 96), (0.5, 0.01, 4)]:
            for store in (False, True):
                with self.subTest(idle=idle, per=per, rate=rate, store=store):
                    s, r = simulate(
                        T0,
                        10,
                        idle_per_day=idle,
                        per_refresh=per,
                        refreshes_per_day=rate,
                        store=store,
                    )
                    est = estimate(s, days(10), refreshes=r)
                    self.assertIs(est.status, Status.ESTIMATE)
                    truth = est.level / (idle + per * rate)
                    self.assertLessEqual(est.days_low, truth * 1.02)
                    self.assertGreaterEqual(est.days_high, truth * 0.98)
                    self.assertLessEqual(est.days_low, est.days)
                    self.assertLessEqual(est.days, est.days_high)

    def test_noisy_readings_never_over_promise_the_cautious_end(self):
        for seed in range(12):
            for idle, per, rate in [
                (0.3, 0.04, 24),
                (1.0, 0.0, 0),
                (0.1, 0.05, 96),
                (0.5, 0.01, 4),
            ]:
                with self.subTest(seed=seed, idle=idle, rate=rate):
                    s, r = simulate(
                        T0,
                        8,
                        idle_per_day=idle,
                        per_refresh=per,
                        refreshes_per_day=rate,
                        noise_sd=0.35,
                        seed=seed,
                        store=seed % 2 == 0,
                    )
                    est = estimate(s, days(8), refreshes=r, last_reading_at=days(8))
                    drain = idle + per * rate
                    truth = (100 - 8 * drain) / drain
                    self.assertIn(est.status, (Status.ESTIMATE, Status.LOWER_BOUND))
                    self.assertLessEqual(est.days_low, truth * 1.02)

    def test_a_faster_second_half_widens_the_range(self):
        s1, _ = simulate(T0, 6, idle_per_day=0.7, per_refresh=0, refreshes_per_day=0, store=True)
        s2, _ = simulate(
            days(6),
            6,
            start_level=95.8,
            idle_per_day=2.0,
            per_refresh=0,
            refreshes_per_day=0,
            store=True,
        )
        est = estimate(s1 + s2[1:], days(12), last_reading_at=days(12))
        self.assertIn(est.status, (Status.ESTIMATE, Status.LOWER_BOUND))
        self.assertLessEqual(
            est.days_low, est.level / 2.0 * 1.02
        )  # the recent pace is the truth now

    def test_vendor_cap_is_a_ceiling_not_an_estimate(self):
        s = [Sample(days(10 * k), 100 - k, days(10 * k + 9.9)) for k in range(5)]
        est = estimate(s, days(49.9), gen="gen1", last_reading_at=days(49.9))
        self.assertTrue(est.capped or est.capped_low)
        self.assertLessEqual(est.days_high or est.days_low, VENDOR["gen1"].claim_days)
        text = headline(est, "de", "gen1")
        self.assertNotIn("etwa", text)
        self.assertIn("SwitchBot", text)


class Plans(unittest.TestCase):
    def test_varied_rate_separates_idle_and_refresh(self):
        s, r = simulate(
            T0,
            12,
            idle_per_day=0.4,
            per_refresh=0.05,
            refreshes_per_day=lambda d: 48 if d % 4 < 2 else 4,
        )
        est = estimate(s, days(12), refreshes=r, planned_refreshes_per_day=12)
        self.assertIsNotNone(est.split)
        self.assertAlmostEqual(est.split.per_refresh, 0.05, delta=0.01)
        self.assertAlmostEqual(est.split.idle_per_day, 0.4, delta=0.15)
        self.assertLessEqual(est.drain_low, 1.0)
        self.assertGreaterEqual(est.drain_high, 1.0)

    def test_constant_rate_refuses_split(self):
        s, r = simulate(T0, 12, idle_per_day=0.4, per_refresh=0.05, refreshes_per_day=24)
        self.assertIsNone(estimate(s, days(12), refreshes=r).split)

    def test_split_what_if_brackets_truth_on_noisy_readings(self):
        for seed in range(6):
            s, r = simulate(
                T0,
                12,
                idle_per_day=0.4,
                per_refresh=0.05,
                noise_sd=0.35,
                seed=seed,
                refreshes_per_day=lambda d: 48 if d % 4 < 2 else 4,
            )
            est = estimate(s, days(12), refreshes=r)
            if est.split is None:
                continue
            for rate in (1, 12, 96):
                with self.subTest(seed=seed, rate=rate):
                    w = what_if(est, rate)
                    truth = est.level / (0.4 + 0.05 * rate)
                    self.assertLessEqual(w.days_low, truth)
                    if w.days_high is not None:
                        self.assertGreaterEqual(w.days_high, truth)

    def test_split_error_covers_cost_per_refresh_when_idle_drifts(self):
        # Warm and cold days: idle drain drifts, so the fit's residuals are correlated.
        outside = cases = 0
        for phase in range(12):
            for period in (5, 7, 9):

                def idle(day):
                    return 0.5 + 0.35 * math.sin(2 * math.pi * (day + phase / 4) / period)

                def busy(day):
                    return 48 if (day + phase) % 4 < 2 else 4

                samples, refs, level = [], [], 100.0
                for day in range(12):
                    s, r = simulate(
                        days(day),
                        1,
                        start_level=level,
                        idle_per_day=idle(day),
                        per_refresh=0.05,
                        refreshes_per_day=busy(day),
                        store=True,
                    )
                    level -= idle(day) + 0.05 * busy(day)
                    if samples and s[0].level == samples[-1].level:
                        s = s[1:]
                    samples += s
                    refs += r
                split = estimate(samples, days(12), refreshes=refs).split
                if split is None:
                    continue
                cases += 1
                outside += abs(split.per_refresh - 0.05) > 2 * math.sqrt(split.var_refresh)
        self.assertGreater(cases, 20)
        self.assertLessEqual(outside, 2)  # without the correlation factor: 4 of 36

    def test_what_if_without_split_gives_only_the_cautious_end(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        est = estimate(s, days(6), refreshes=r)
        slower, faster = what_if(est, 1), what_if(est, 96)
        self.assertEqual(slower.method, "bounds")
        self.assertIsNone(slower.days_high)
        self.assertAlmostEqual(slower.days_low, est.days_low, places=6)
        self.assertAlmostEqual(
            faster.days_low,
            est.days_low * 24 / est.refreshes_per_day / 4,
            delta=est.days_low * 0.05,
        )

    def test_what_if_at_the_observed_pace_is_the_estimate(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        est = estimate(s, days(6), refreshes=r)
        w = what_if(est, 24)
        self.assertEqual(
            (w.days_low, w.days_high, w.method), (est.days_low, est.days_high, "observed")
        )

    def test_what_if_needs_drain_data(self):
        self.assertIsNone(what_if(estimate([], days(1)), 12))

    def test_split_range_too_wide_becomes_a_lower_bound(self):
        est = split_history(plan=8)
        self.assertIs(est.status, Status.LOWER_BOUND)
        self.assertIs(est.reason, Reason.WIDE_RANGE)

    def test_faster_plan_without_split_is_a_schedule_change(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        same = estimate(s, days(6), refreshes=r, planned_refreshes_per_day=24)
        faster = estimate(s, days(6), refreshes=r, planned_refreshes_per_day=96)
        self.assertIs(same.status, Status.ESTIMATE)
        self.assertIs(faster.status, Status.LOWER_BOUND)
        self.assertIs(faster.reason, Reason.SCHEDULE_CHANGED)
        self.assertLess(faster.days_low, same.days_low / 3)

    def test_lower_bound_follows_a_faster_plan(self):
        s, r = simulate(
            T0, 15, start_level=88, idle_per_day=0.0, per_refresh=0.07, refreshes_per_day=1
        )
        now = dict(refreshes=r, gen="gen2", last_reading_at=days(15))
        kept = estimate(s, days(15), planned_refreshes_per_day=1, **now)
        hourly = estimate(s, days(15), planned_refreshes_per_day=24, **now)
        self.assertAlmostEqual(hourly.days_low * 24, kept.days_low, delta=kept.days_low * 0.08)
        self.assertLess(hourly.days_low, hourly.level / (0.07 * 24))


class Dwell(unittest.TestCase):
    def test_existing_rule_without_estimate(self):
        est = estimate([], days(1))
        self.assertEqual(min_dwell(est, 50, 96), BASE_MIN_DWELL)
        self.assertEqual(min_dwell(est, 20, 96), BASE_MIN_DWELL * 2)

    def test_split_lengthens_dwell_when_runtime_is_short(self):
        est = split_history(plan=96)
        dwell = min_dwell(est, est.level, 96)
        self.assertGreater(dwell, BASE_MIN_DWELL * 2)
        self.assertLessEqual(dwell, MAX_DWELL)

    def test_dwell_does_not_switch_itself_off(self):
        # The scheduler's plan honours the dwell: 96 a day before it, 8 a day after.
        before, after = split_history(plan=96), split_history(plan=8)
        self.assertEqual(min_dwell(before, before.level, 96), min_dwell(after, after.level, 96))

    def test_never_shorter_than_existing_rule(self):
        s, r = simulate(
            T0,
            12,
            idle_per_day=0.4,
            per_refresh=0.05,
            refreshes_per_day=lambda d: 48 if d % 4 < 2 else 4,
        )
        est = estimate(s, days(12), refreshes=r)
        self.assertEqual(min_dwell(est, 25, 12), BASE_MIN_DWELL * 2)


class Copy(unittest.TestCase):
    def test_when(self):
        self.assertEqual(when(datetime(2027, 3, 15), "de"), f"Mitte{NB}März")
        self.assertEqual(when(datetime(2027, 3, 3), "en"), f"early{NB}March")

    def test_at_least_date_rounds_down(self):
        self.assertEqual(when_floor(datetime(2027, 3, 11)).day, 10)
        self.assertEqual(when_floor(datetime(2027, 3, 25)).day, 20)
        self.assertEqual(when_floor(datetime(2027, 3, 5)), datetime(2027, 2, 28))
        self.assertEqual(when_floor(datetime(2027, 3, 31)).day, 31)

    def test_span_rounds_outward_and_mixes_units(self):
        self.assertEqual(span(95, 120, "de"), f"3 bis 4{NB}Monate")
        self.assertEqual(span(5, 5.5, "de"), f"5 bis 6{NB}Tage")
        self.assertEqual(span(5, 5, "en"), f"about 5{NB}days")
        self.assertEqual(span(20, None, "de"), f"mindestens 2{NB}Wochen")
        self.assertEqual(span(14, 140, "de"), f"2{NB}Wochen bis 5{NB}Monate")
        self.assertEqual(span(60, 800, "en"), f"1{NB}month to 3{NB}years")

    def test_collecting_copy_is_singular_aware_and_has_no_comma_before_und(self):
        s = [Sample(days(0), 100, days(0)), Sample(days(1.5), 99), Sample(days(2), 97)]
        text = headline(estimate(s, days(2)), "de")
        self.assertEqual(
            text,
            f"Noch zu wenig Daten für eine Prognose. Es fehlen noch 1{NB}Tag und 1{NB}Prozentpunkt Verbrauch.",
        )
        self.assertNotIn(", und", text)

    def test_collecting_on_gen2_names_the_first_lower_bound(self):
        s = [Sample(days(0), 100, days(0.2)), Sample(days(3), 99, days(5))]
        text = headline(estimate(s, days(5), gen="gen2", last_reading_at=days(5)), "de", "gen2")
        self.assertIn(f"frühestens am 15.{NB}Dezember", text)

    def test_short_runtime_names_the_day(self):
        text = headline(split_history(plan=96), "de", "gen1")
        self.assertTrue(text.startswith(f"Reicht noch 3 bis 4{NB}Tage, etwa bis "), text)
        self.assertIn("Dezember", text)

    def test_estimate_headline(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        text = headline(estimate(s, days(6), refreshes=r), "de")
        self.assertEqual(text, f"Reicht etwa bis Mitte{NB}Februar{NB}2027, 2 bis 3{NB}Monate.")

    def test_basis_says_history_without_a_charge_and_names_the_charge_otherwise(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        self.assertIn("Tagen Verlauf", basis(estimate(s, days(6), refreshes=r), "de"))
        before = [Sample(days(i), 60 - 2 * i) for i in range(5)]
        after = [Sample(days(4.1), 70), Sample(days(4.2), 100, days(4.3))] + [
            Sample(days(4.3 + i), 100 - i) for i in range(1, 7)
        ]
        est = estimate(before + after, days(10.3))
        self.assertIn(f"seit dem Laden am 5.{NB}Dezember", basis(est, "de"))
        self.assertIn("Gerechnet mit gleichmäßigem Verbrauch.", basis(est, "de"))
        self.assertEqual(
            charge_note(est, "de"),
            f"Am 5.{NB}Dezember stieg der Akkustand von 52{NB}% auf 100{NB}%.",
        )

    def test_at_least_headline_never_promises_more_than_the_bound(self):
        now = datetime(2026, 12, 11, 9, tzinfo=UTC)
        est = Estimate(
            Status.LOWER_BOUND,
            now,
            level=80,
            days_low=(datetime(2027, 3, 15, 9, tzinfo=UTC) - now).days,
            window_days=20,
            drop_points=2,
            reason=Reason.FEW_POINTS,
        )
        self.assertEqual(headline(est, "de"), f"Reicht mindestens bis Anfang{NB}März{NB}2027.")

    def test_at_least_headline_names_the_day_under_eight_weeks(self):
        # 14.4 days from 11 December: "Mitte Dezember" (to the 20th) would drop a third of it.
        now = datetime(2026, 12, 11, 10, tzinfo=UTC)
        est = Estimate(
            Status.LOWER_BOUND,
            now,
            level=18,
            days_low=14.4,
            window_days=8,
            drop_points=27,
            reason=Reason.WIDE_RANGE,
        )
        self.assertEqual(headline(est, "de"), f"Reicht mindestens bis 25.{NB}Dezember.")
        self.assertEqual(headline(est, "en"), f"Lasts at least until 25{NB}December.")

    def test_a_capped_central_value_reads_as_a_ceiling(self):
        now = datetime(2026, 12, 11, 9, tzinfo=UTC)
        est = Estimate(
            Status.ESTIMATE,
            now,
            level=96,
            days=730,
            days_low=420,
            days_high=730,
            window_days=40,
            drop_points=4,
            capped=True,
        )
        text = headline(est, "de", "gen1")
        self.assertNotIn("etwa", text)
        self.assertTrue(text.startswith("Reicht mindestens bis "), text)
        self.assertTrue(text.endswith(f"Mehr als 2{NB}Jahre nennt SwitchBot nicht."), text)
        self.assertEqual(short(est, "de", "gen1"), f"noch mindestens 13{NB}Monate")

    def test_short_phrases(self):
        self.assertEqual(short(split_history(plan=8), "de"), f"noch mindestens 2{NB}Wochen")
        self.assertEqual(short(estimate([], days(1)), "en"), "no reading yet")

    def test_no_dash_and_real_umlauts_in_copy(self):
        s, r = simulate(T0, 6, idle_per_day=0.3, per_refresh=0.04, refreshes_per_day=24)
        cases = [
            estimate(s, days(6), refreshes=r),
            estimate([], T0),
            split_history(plan=8),
            split_history(plan=96),
        ]
        for est in cases:
            for text in (headline(est, "de"), basis(est, "de") or "", short(est, "de")):
                self.assertNotIn("—", text)
                self.assertNotIn("–", text)
                for bad in ("Maerz", "gleichmaess", "fruehestens", "naechst"):
                    self.assertNotIn(bad, text)


class Generation(unittest.TestCase):
    def test_model_codes(self):
        self.assertEqual(generation("W8402010"), "gen1")
        self.assertEqual(generation("W8502020"), "gen2")
        self.assertIsNone(generation("W1234"))
        self.assertIsNone(generation(None))


if __name__ == "__main__":
    unittest.main()


class VendorCeilingScalesWithLevel(unittest.TestCase):
    def test_ceiling_at_95_percent_is_95_percent_of_claim(self):
        from custom_components.artframe_studio.battery_model import cap_to_claim

        days, capped = cap_to_claim(10_000.0, "gen1", 95.0)
        self.assertTrue(capped)
        self.assertAlmostEqual(days, 0.95 * VENDOR["gen1"].claim_days)

    def test_full_battery_keeps_full_claim(self):
        from custom_components.artframe_studio.battery_model import cap_to_claim

        self.assertEqual(cap_to_claim(10_000.0, "gen2", 100.0), (VENDOR["gen2"].claim_days, True))

    def test_below_ceiling_untouched(self):
        from custom_components.artframe_studio.battery_model import cap_to_claim

        self.assertEqual(cap_to_claim(100.0, "gen1", 50.0), (100.0, False))


class SpanVectors(unittest.TestCase):
    """The panel's TypeScript port reads the same file, so both round the span alike."""

    def test_span_matches_the_shared_vectors(self):
        path = Path(__file__).parent / "fixtures" / "battery_copy_vectors.json"
        cases = json.loads(path.read_text(encoding="utf-8"))["cases"]
        self.assertGreater(len(cases), 100)
        for case in cases:
            with self.subTest(case=case):
                self.assertEqual(span(case["low"], case["high"], case["lang"]), case["text"])
