"""The level sags after an image change and recovers by itself: no charge and no drain."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
import json
from pathlib import Path
from typing import Any

import pytest

from custom_components.artframe_studio.battery_model import Estimate, Sample, Status
from custom_components.artframe_studio.battery_runtime import estimate

T0 = datetime(2026, 12, 13, 16, 0, tzinfo=UTC)
SERIES: dict[str, Any] = json.loads(
    (Path(__file__).parent / "fixtures" / "battery_sag_after_refresh.json").read_text("utf-8")
)
NOW_H: float = SERIES["now_h"]


def hours(n: float) -> datetime:
    return T0 + timedelta(hours=n)


def replay(name: str, now_h: float = NOW_H) -> Estimate:
    """The estimate of a recorded frame with the polls made up to now_h."""
    rows = [
        Sample(hours(first), level, hours(min(last, now_h)))
        for level, first, last in SERIES[name]["rows"]
        if first <= now_h
    ]
    refreshes = [hours(h) for h in SERIES[name]["refreshes"] if h <= now_h]
    return estimate(rows, hours(now_h), refreshes=refreshes)


def sagging(start_h: float, level: int, cycles: int) -> list[Sample]:
    """Twelve-hour cycles: nine hours at the rested level, then three hours 4 points lower."""
    rows = []
    for k in range(cycles):
        at = start_h + 12 * k
        rows.append(Sample(hours(at), level, hours(at + 8.9)))
        rows.append(Sample(hours(at + 9), level - 4, hours(at + 11.9)))
    return rows


@pytest.mark.parametrize(("name", "level", "drop"), [("sag_a", 44, 2), ("sag_b", 95, 5)])
def test_recorded_sags_keep_one_window_over_all_four_days(name: str, level: int, drop: int) -> None:
    est = replay(name)
    assert est.last_charge is None
    assert est.window_days > 3.5
    assert est.missing_days == 0
    # The drop of the rested level, not of the lows (40 and 92).
    assert (est.level, est.drop_points) == (level, drop)


def test_only_the_missing_drop_holds_the_forecast_back() -> None:
    few, enough = replay("sag_a"), replay("sag_b")
    assert (few.status, few.missing_points) == (Status.COLLECTING, 2)
    assert enough.status is Status.ESTIMATE
    assert enough.days_low is not None
    assert enough.days_low > 50


@pytest.mark.parametrize("name", ["sag_a", "sag_b"])
def test_no_poll_of_the_four_days_reads_as_a_charge(name: str) -> None:
    for _, first, last in SERIES[name]["rows"]:
        for now_h in (first, last):
            est = replay(name, now_h)
            assert est.last_charge is None, now_h
            assert est.status is not Status.RISING, now_h


@pytest.mark.parametrize(
    ("name", "start_h", "level", "drop", "missing"),
    [("steady_a", 0.035, 86, 2, 2), ("steady_b", 0.034, 83, 1, 3)],
)
def test_a_smooth_frame_reads_as_before(
    name: str, start_h: float, level: int, drop: int, missing: int
) -> None:
    est = replay(name)
    assert est.status is Status.COLLECTING
    assert est.last_charge is None
    assert est.window_start == hours(start_h)
    assert (est.level, est.drop_points) == (level, drop)
    assert (est.missing_days, est.missing_points) == (0, missing)


def test_small_rebounds_without_a_sag_keep_the_lowest_level() -> None:
    rows = [
        Sample(hours(0), 90, hours(24)),
        Sample(hours(24.2), 88, hours(25)),
        Sample(hours(25.2), 89, hours(80)),
    ]
    est = estimate(rows, hours(80))
    assert (est.level, est.drop_points) == (88, 2)


def test_a_real_charge_between_sags_is_the_charge() -> None:
    before = sagging(0, 60, 4)
    climb = [Sample(hours(48 + k / 4), 60 + 8 * k, hours(48.1 + k / 4)) for k in range(5)]
    after = sagging(49.25, 92, 4)
    est = estimate(before + climb + after, hours(97))
    assert est.last_charge == hours(48.25)
    assert (est.charge_from, est.charge_to) == (60, 92)


def test_a_charge_that_starts_in_a_sag_is_reported_as_rising() -> None:
    climb = [Sample(hours(48 + k / 4), 56 + 5 * k, hours(48.1 + k / 4)) for k in range(5)]
    est = estimate(sagging(0, 60, 4) + climb, hours(49.2))
    assert est.status is Status.RISING
    assert est.last_charge is not None
    assert est.last_charge >= hours(48)


def test_a_recovery_in_several_steps_is_not_rising() -> None:
    # It falls in small steps too, so the readings right before the climb show little noise.
    levels = [60, 59, 58, 57, 56, 57, 58, 60]
    wave = [Sample(hours(48 + k / 4), v, hours(48.1 + k / 4)) for k, v in enumerate(levels)]
    est = estimate(sagging(0, 60, 4) + wave, hours(49.9))
    assert est.status is not Status.RISING
    assert est.last_charge is None


def draining_with_sags() -> list[Sample]:
    """Five days, one point a day, a sag every twelve hours, rested at 55 in the end."""
    return [s for day in range(5) for s in sagging(24 * day, 60 - day, 2)] + [
        Sample(hours(120), 55, hours(126))
    ]


def test_a_sag_right_before_now_keeps_the_forecast() -> None:
    rows = draining_with_sags()
    rest = estimate(rows, hours(126))
    sag = estimate([*rows, Sample(hours(126.1), 51, hours(127))], hours(127))
    assert rest.status is sag.status is Status.ESTIMATE
    assert (sag.level, sag.drop_points) == (rest.level, rest.drop_points) == (55, 5)


def test_a_low_that_outlasts_a_sag_counts_as_drain() -> None:
    rows = [*draining_with_sags(), Sample(hours(126.1), 51, hours(139))]
    est = estimate(rows, hours(139))
    assert (est.level, est.drop_points) == (51, 9)


def test_a_rested_level_that_never_falls_stops_asking_for_days() -> None:
    est = estimate(sagging(0, 60, 8), hours(95))
    assert est.status is Status.NOT_DRAINING
    assert est.missing_days == 0
