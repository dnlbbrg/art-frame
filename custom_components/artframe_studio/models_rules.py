"""Data model of one repeating time rule of a rotation, read by the pure engine."""

from __future__ import annotations

from dataclasses import dataclass, field, fields
from typing import Any, Literal

from .serializable import Serializable

type Repeat = Literal["daily", "weekly", "monthly"]
type Outside = Literal["hold", "source"]


@dataclass(frozen=True, slots=True)
class TimeRule(Serializable):
    """One repeating time of a rotation; the rotation runs while any of its rules is active."""

    id: str
    start_date: str  # ISO date, nothing runs before 00:00 of it
    repeat: Repeat = "weekly"
    every: int = 1
    # Weekly only: the weekdays an occurrence starts on, 0 Monday to 6 Sunday.
    weekdays: list[int] = field(default_factory=list)
    # Monthly only: a day 1 to 28 or -1 (last), or the n-th (1 to 4 or -1) weekday of the month.
    month_day: int | None = None
    month_week: int | None = None
    month_weekday: int | None = None
    end_date: str | None = None  # last date an occurrence may start on, inclusive
    start: str = "08:00"
    end: str = "20:00"
    end_day: int = 0  # days from the occurrence's start date to its end date
    skip: list[str] = field(default_factory=list)  # nominal dates that do not happen
    add: list[str] = field(default_factory=list)  # extra occurrence dates
    album_id: str = ""  # "" for the slideshow's own source

    def key(self) -> tuple[Any, ...]:
        """Return a hashable identity for caches (lists as tuples)."""
        return tuple(
            tuple(value) if isinstance(value, list) else value
            for value in (getattr(self, f.name) for f in fields(self))
        )
