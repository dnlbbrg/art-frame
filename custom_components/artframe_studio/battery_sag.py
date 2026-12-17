"""The rested level of a frame battery: readings without the sag an image change causes.

Pure Python, no Home Assistant imports.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from .battery_model import Sample

# A first-generation frame reports 3 to 6 points less after an image change and returns to its
# rested level within ten hours (measured on two frames over four days). Both limits leave a
# margin. A deeper or longer low is a real drop, so a charge after it is still found.
SAG_MIN_POINTS = 3
SAG_MAX_POINTS = 8
SAG_MAX_TIME = timedelta(hours=12)
# The rested level itself drains a little during a sag, so the recovery may end this much lower.
RECOVERY_POINTS = 2


def rested(samples: list[Sample], now: datetime) -> tuple[list[Sample], int]:
    """Return the readings at the rested level and the deepest sag seen (0 for none).

    A reading is in a sag when the level was higher shortly before it and is back there shortly
    after it. The voltage drops under load and recovers by itself, so neither way says anything
    about the charge. A frame without sags keeps every reading.
    """
    levels = [_rested_level(samples, i) for i in range(len(samples))]
    depths = [level - s.level for level, s in zip(levels, samples, strict=True)]
    sag = max((d for d in depths if SAG_MIN_POINTS <= d <= SAG_MAX_POINTS), default=0)
    if not sag:
        return samples, 0
    open_from, before = _open_sag(samples, now)
    out: list[Sample] = []
    sagged = False
    for i, s in enumerate(samples):
        if 0 < depths[i] <= SAG_MAX_POINTS or (
            i >= open_from and RECOVERY_POINTS < before - s.level <= SAG_MAX_POINTS
        ):
            sagged = True
            continue
        # Back at the same level: the row before the sag goes on. Its `until` stays before the
        # sag, because a frame that sags runs on its battery and its plateau is over.
        # shortcut: a frame put on the cable at 100 after a sag counts that time as drain,
        # upgrade when the API reports charging.
        if sagged and out and s.level == out[-1].level:
            continue
        out.append(s)
        sagged = False
    return out, sag


def _rested_level(samples: list[Sample], i: int) -> int:
    """Return the lower of the levels around reading i, or its own level without a recovery."""
    s = samples[i]
    before = after = s.level
    for j in range(i - 1, -1, -1):
        # A row held until the next one began (recorder rows have no `until`).
        if s.at - samples[j + 1].at > SAG_MAX_TIME:
            break
        before = max(before, samples[j].level)
    for later in samples[i + 1 :]:
        if later.at - s.at > SAG_MAX_TIME:
            break
        after = max(after, later.level)
    return min(before, after) if after >= before - RECOVERY_POINTS else s.level


def _open_sag(samples: list[Sample], now: datetime) -> tuple[int, int]:
    """Index and level before a sag that may still recover: a fall of a sag's size at once.

    It counts as a drop once it has lasted longer than a sag does.
    """
    for i in range(len(samples) - 1, 0, -1):
        if now - samples[i].at > SAG_MAX_TIME:
            break
        if samples[i - 1].level - samples[i].level >= SAG_MIN_POINTS:
            return i, samples[i - 1].level
    return len(samples), 0
