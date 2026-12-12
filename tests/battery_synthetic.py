"""Synthetic battery histories for the worked examples and tests.

A frame drains idle_per_day points per day plus per_refresh points per image
change. The coordinator polls every poll_minutes and the reading is rounded to a
whole percent (or to `step` percent). Two storage modes:

- recorder (default): only changes are kept, like the HA recorder, `until` is None
- store: run-length rows with `until`, the last poll that saw the level, like the local store

noise_sd adds Gaussian reading noise before rounding (seeded, so tests are repeatable).
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import random

from custom_components.artframe_studio.battery_runtime import Sample


def simulate(
    start: datetime,
    days: float,
    *,
    start_level: float = 100.0,
    idle_per_day: float,
    per_refresh: float,
    refreshes_per_day: float | Callable[[int], float],
    poll_minutes: int = 15,
    store: bool = False,
    step: int = 1,
    noise_sd: float = 0.0,
    seed: int = 7,
) -> tuple[list[Sample], list[datetime]]:
    rng = random.Random(seed)
    samples: list[Sample] = []
    refreshes: list[datetime] = []
    level = start_level
    steps = int(days * 24 * 60 / poll_minutes)
    next_refresh = 0.0
    for i in range(steps + 1):
        minutes = i * poll_minutes
        day = int(minutes // 1440)
        rate = refreshes_per_day(day) if callable(refreshes_per_day) else refreshes_per_day
        at = start + timedelta(minutes=minutes)
        if i > 0:
            level -= idle_per_day * poll_minutes / 1440
            if rate > 0:
                while next_refresh <= minutes:
                    refreshes.append(start + timedelta(minutes=next_refresh))
                    level -= per_refresh
                    next_refresh += 1440 / rate
            else:
                next_refresh = minutes + poll_minutes
        noisy = level + (rng.gauss(0, noise_sd) if noise_sd else 0.0)
        reading = max(0, min(100, step * round(noisy / step)))
        if samples and samples[-1].level == reading:
            if store:
                samples[-1] = Sample(samples[-1].at, reading, at)
            continue
        samples.append(Sample(at, reading, at if store else None))
    return samples, refreshes
