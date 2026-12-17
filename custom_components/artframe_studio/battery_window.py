# ruff: noqa: D401
"""Readings of one frame battery to the window the forecast fits: cleaning, glitches, charges.

Pure Python, no Home Assistant imports.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import itertools
import math

from .battery_model import Sample

# A rise of this many points (at least two reporting steps) over the lowest reading is a charge.
CHARGE_RISE_POINTS = 3
# A change of this many points at once needs a second reading before it counts (glitch guard).
JUMP_POINTS = 3
JUMP_CONFIRM_POINTS = 2
# A charge climbs over at least this many readings in a row: a frame's reading jitters by a few
# points around its wakes (43, 46, 40, 46), and one up-step of that is no charge.
CHARGE_MIN_READINGS = 3
# The frame's own noise is read from this many readings up to the climb's start, so an old
# discharge step or glitch no longer hides a real charge.
NOISE_READINGS = 4
# The level counts as rising while the latest rise is at most this old.
RISING_FRESH = timedelta(hours=2)


def clean(samples: list[Sample]) -> list[Sample]:
    """Sorted, valid readings only. 'unknown', 'unavailable' and the stored 'wn' never get here."""
    return sorted((s for s in samples if 0 <= s.level <= 100), key=lambda s: s.at)


def denoise(samples: list[Sample]) -> list[Sample]:
    """Drop single glitch readings.

    A change of JUMP_POINTS or more at once counts only when a second poll confirms it:
    the store saw the level at two polls (`until` after `at`), or the next reading stays
    within JUMP_CONFIRM_POINTS of it or moves on in the same direction. A jump that is
    the latest reading waits for the next poll. Small steps count at once.
    """
    out: list[Sample] = []
    for i, s in enumerate(samples):
        if not out or abs(s.level - out[-1].level) < JUMP_POINTS:
            out.append(s)
            continue
        if s.until is not None and s.until > s.at:
            out.append(s)
            continue
        up = s.level > out[-1].level
        if i + 1 >= len(samples):
            # The latest reading: a jump waits for the next poll, unless it continues a climb.
            if up and len(out) >= 2 and out[-1].level > out[-2].level:
                out.append(s)
            continue
        nxt = samples[i + 1].level
        if (nxt >= s.level - JUMP_CONFIRM_POINTS) if up else (nxt <= s.level + JUMP_CONFIRM_POINTS):
            out.append(s)
    return out


def step_size(samples: list[Sample]) -> int:
    """The reporting step, the greatest common divisor of all observed changes.

    The API documents an integer 0 to 100 but not its step. With few
    changes this overstates the step, which only widens the range: the safe direction.
    """
    g = 0
    for a, b in itertools.pairwise(samples):
        g = math.gcd(g, abs(b.level - a.level))
    return max(1, g)


def since_last_charge(
    samples: list[Sample], step: int = 1, sag: int = 0
) -> tuple[list[Sample], datetime | None, int | None]:
    """Readings since the last charge, when that charge was seen and the level it started from.

    A charge is a reading at least max(CHARGE_RISE_POINTS, 2 steps) above the lowest
    level since the current window opened, where a level counts as reached once two
    readings in a row are at or below it. Smaller rises are noise and stay in the window.
    It also rises by more than `sag`, the frame's own sag after an image change (battery_sag):
    a recovery climbs that far without a charge.
    """
    rise = max(CHARGE_RISE_POINTS, 2 * step, sag + 1)
    start = 0
    lowest = floor = samples[0].level
    charged_at = None
    charge_from = None
    climbing = False
    for i, s in enumerate(samples):
        if climbing and s.level >= samples[i - 1].level:
            lowest = floor = s.level  # still the same charge
            continue
        climbing = False
        if s.level >= lowest + rise:
            start, charged_at, charge_from = i, s.at, floor
            lowest = floor = s.level
            climbing = True
            continue
        floor = min(floor, s.level)
        # A low counts once two readings in a row reach it, so one noisy dip is no charge's start.
        if i > start:
            lowest = min(lowest, max(s.level, samples[i - 1].level))
    return samples[start:], charged_at, charge_from


def drain_start(window: list[Sample], charged: bool) -> list[Sample] | None:
    """The readings from the moment the level started to fall, None while no drop yet.

    After a charge or at 100 the level can sit on a plateau (on the cable or just full).
    With the store's `until` the plateau ends at the last poll that saw the peak. A recorder
    row only says when the peak was first seen, so the window starts at the first drop
    instead: counting the plateau as drain time would make the runtime look longer.
    """
    peak, p = window[0].level, 0
    for i in range(1, len(window)):
        if window[i].level < peak:
            break
        peak, p = window[i].level, i
    else:
        return None
    if not (charged or peak >= 100):
        return window[p:]  # no plateau: the level was draining when it was first seen
    top = window[p]
    if top.until is not None:
        return [Sample(top.until, peak, top.until), *window[i:]]
    return window[i:]


def step_events(window: list[Sample]) -> list[tuple[float, int]]:
    """(seconds since start, level) each time the running minimum falls.

    The running minimum ignores rebounds of one or two points.
    """
    t0 = window[0].at
    events = [(0.0, window[0].level)]
    lowest = window[0].level
    for s in window[1:]:
        if s.level < lowest:
            lowest = s.level
            events.append(((s.at - t0).total_seconds(), lowest))
    return events


def rising(
    accepted: list[Sample], now: datetime, step: int, sag: int = 0
) -> tuple[datetime, int] | None:
    """(since, from level) while the level climbs by a charge's rise and the climb is fresh.

    The API has no charging flag, so this is the only sign of charging. A climb no higher than
    the frame's own sag is the recovery after an image change.
    """
    if len(accepted) < 2 or now - accepted[-1].at > RISING_FRESH:
        return None
    i = len(accepted) - 1
    while i > 0 and accepted[i - 1].level < accepted[i].level:
        i -= 1
    # The frame's own noise: the largest swing between two of the readings around the climb's start.
    noise = max(
        (
            abs(b.level - a.level)
            for a, b in itertools.pairwise(accepted[max(0, i - NOISE_READINGS + 1) : i + 1])
        ),
        default=0,
    )
    climb = accepted[-1].level - accepted[i].level
    if (
        len(accepted) - i < CHARGE_MIN_READINGS
        or climb < max(CHARGE_RISE_POINTS, 2 * step)
        or climb <= max(noise, sag)
    ):
        return None
    return accepted[i + 1].at, accepted[i].level
