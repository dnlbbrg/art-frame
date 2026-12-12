"""Scheduler building blocks: the queue and library protocols, time spans and window rules."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Protocol

from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util

from .models import Album, Delivery, LibraryImage, Orientation, Rotation

TICK_INTERVAL = timedelta(minutes=1)
SOURCE = "schedule"
# next_runs() scans minute by minute this far ahead for the next allowed slot.
LOOKAHEAD = timedelta(days=8)


class DeliveryQueueLike(Protocol):
    """The part of DeliveryQueue the scheduler uses."""

    async def submit(
        self,
        image_id: str,
        *,
        fit: str = "cover",
        priority: int,
        source: str,
        temporary_seconds: int | None = None,
    ) -> Delivery:
        """Queue an image for the frame."""
        ...

    async def cancel(self, delivery_id: str, *, error: str = "cancelled") -> bool:
        """Cancel a delivery that has not started uploading."""
        ...

    async def restore(self) -> Delivery | None:
        """Show the image from before a temporary show."""
        ...

    def current(self) -> Delivery | None:
        """Return the delivery in flight."""
        ...

    def history(self) -> list[Delivery]:
        """Return the last finished deliveries."""
        ...


class AlbumSource(Protocol):
    """The part of Library the scheduler uses."""

    async def albums(self) -> list[Album]:
        """Return all albums."""
        ...

    async def get(self, image_id: str) -> LibraryImage:
        """Return one image."""
        ...

    async def live_images(self) -> list[LibraryImage]:
        """Return every picture not in the trash, oldest first."""
        ...


def _minutes(value: str) -> int:
    """Parse HH:MM to minutes since midnight."""
    try:
        hours, minutes = value.split(":")
        total = int(hours) * 60 + int(minutes)
    except ValueError:
        raise ServiceValidationError(f"Invalid time {value!r}, expected HH:MM") from None
    if not 0 <= total < 24 * 60 or not 0 <= int(minutes) < 60:
        raise ServiceValidationError(f"Invalid time {value!r}, expected HH:MM")
    return total


def _in_span(now: datetime, start: int, end: int) -> bool:
    """Return True when the local time of day is in [start, end); spans may wrap midnight."""
    current = now.hour * 60 + now.minute
    if start <= end:
        return start <= current < end
    return current >= start or current < end


def _next_minute(at: datetime) -> datetime:
    """Return the local time one real minute later.

    Aware arithmetic in one zone steps by wall clock and lands on times the spring DST switch
    skips (02:00 to 02:59), which no tick ever sees. Step in UTC and convert back instead.
    """
    return dt_util.as_local(dt_util.as_utc(at) + timedelta(minutes=1))


def fits_orientation(width: int, height: int, orientation: Orientation) -> bool:
    """Return True when a picture hangs the frame's way; square and unknown sizes fit both."""
    if width <= 0 or height <= 0 or width == height:
        return True
    return (width > height) == (orientation == "landscape")


def preferred_pool(images: list[tuple[str, int, int]], orientation: Orientation) -> list[str]:
    """Return the ids a shuffle on a frame of this orientation draws from.

    The pictures that hang the frame's way, once there are at least two of them (one alone
    would repeat on every change); otherwise all. Mirrored by preferredPool in the panel's
    suggestion-logic.ts, both read tests/fixtures/orientation_pick_vectors.json.
    """
    fitting = [i for i, w, h in images if fits_orientation(w, h, orientation)]
    return fitting if len(fitting) >= 2 else [i for i, _, _ in images]


def window_source(rotation: Rotation, now: datetime) -> tuple[str, list[str]] | None:
    """Return what the rotation draws from at `now`: (source, album ids), None outside its windows.

    A window album outside the rotation's own albums narrows that window to that one album
    (the per-window album of the schedules editor); an album of the source, or none, means
    the whole source. The library and the frame's own pictures ignore the window album.
    """
    own = rotation.album_ids or ([rotation.album_id] if rotation.album_id else [])
    if not rotation.windows:
        return rotation.source, own
    for window in rotation.windows:
        start, end = _minutes(window["start"]), _minutes(window["end"])
        days = window["days"]
        if not _in_span(now, start, end):
            continue
        # After midnight inside a wrapping window the window began on the previous day.
        began = now.weekday()
        if start > end and now.hour * 60 + now.minute < end:
            began = (began - 1) % 7
        if began in days:
            narrowed = str(window.get("album_id") or "")
            if rotation.source == "albums" and narrowed and narrowed not in own:
                return rotation.source, [narrowed]
            return rotation.source, own
    return None


def window_album(rotation: Rotation, now: datetime) -> str | None:
    """Return the album of the window active at `now`, the rotation album without windows."""
    active = window_source(rotation, now)
    if active is None:
        return None
    return active[1][0] if active[1] else rotation.album_id


def validate(rotation: Rotation) -> None:
    """Raise ServiceValidationError for malformed windows."""
    if rotation.interval_minutes < 1:
        raise ServiceValidationError("The interval must be at least one minute")
    for window in rotation.windows:
        if not all(k in window for k in ("days", "start", "end")):
            raise ServiceValidationError("A window needs days, start and end")
        _minutes(window["start"])
        _minutes(window["end"])
        if not window["days"] or any(d not in range(7) for d in window["days"]):
            raise ServiceValidationError("Window days must be 0 (Monday) to 6 (Sunday)")
