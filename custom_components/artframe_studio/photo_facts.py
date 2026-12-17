"""What a photo's header says about when and where it was taken (EXIF date, sub-second and GPS).

Sync, run in an executor. Only the header is read, never the pixels, and nothing here raises: a
picture with broken or missing EXIF just has no facts.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from io import BytesIO
import math
from pathlib import Path
from typing import Any

from PIL import Image

_EXIF_IFD = 0x8769
_GPS_IFD = 0x8825
_DATE_TIME_ORIGINAL = 0x9003
_DATE_TIME_DIGITIZED = 0x9004
_DATE_TIME = 0x0132  # IFD0: the last edit, trusted least
_SUBSEC_ORIGINAL = 0x9291
_FIRST_YEAR = 1990
_LAST_YEAR = 2100


@dataclass(frozen=True, slots=True)
class PhotoFacts:
    """Facts from the header: local camera time (ISO, seconds), EXIF sub-second digits, GPS fix."""

    taken_at: str | None = None
    taken_subsec: str | None = None
    gps: tuple[float, float] | None = None


def _date(value: Any) -> str | None:
    """Return an EXIF "YYYY:MM:DD HH:MM:SS" string as ISO time, None when it is no real date."""
    if not isinstance(value, str):
        return None
    try:
        moment = datetime.strptime(value.strip("\0 "), "%Y:%m:%d %H:%M:%S")
    except ValueError:
        return None
    return moment.isoformat() if _FIRST_YEAR <= moment.year <= _LAST_YEAR else None


def _degrees(parts: Any, ref: Any, negative: str) -> float:
    """Return degrees, minutes, seconds as signed degrees; the reference letter gives the sign."""
    degrees, minutes, seconds = (float(p) for p in parts)
    value = degrees + minutes / 60 + seconds / 3600
    return -value if ref == negative else value


def _gps(gps: Any) -> tuple[float, float] | None:
    try:
        lat = _degrees(gps[2], gps[1], "S")
        lon = _degrees(gps[4], gps[3], "W")
    except KeyError, TypeError, ValueError, ZeroDivisionError:
        return None
    if not (math.isfinite(lat) and math.isfinite(lon)) or abs(lat) > 90 or abs(lon) > 180:
        return None
    return None if (lat, lon) == (0.0, 0.0) else (lat, lon)


def _facts(image: Image.Image) -> PhotoFacts:
    exif = image.getexif()
    detail = exif.get_ifd(_EXIF_IFD)
    stamps = (
        detail.get(_DATE_TIME_ORIGINAL),
        detail.get(_DATE_TIME_DIGITIZED),
        exif.get(_DATE_TIME),
    )
    taken = next((d for stamp in stamps if (d := _date(stamp)) is not None), None)
    digits = "".join(c for c in str(detail.get(_SUBSEC_ORIGINAL, "")) if c.isdigit())
    return PhotoFacts(taken, digits or None, _gps(exif.get_ifd(_GPS_IFD)))


def read(data: bytes) -> PhotoFacts:
    """Return the facts in the header of the picture ``data``; empty facts when unreadable."""
    try:
        with Image.open(BytesIO(data)) as image:
            return _facts(image)
    except Exception:  # Pillow raises many types for bad input; this never raises
        return PhotoFacts()


def read_from_path(path: Path) -> PhotoFacts:
    """Return the facts in the header of the picture file at ``path``; empty when unreadable."""
    try:
        with Image.open(path) as image:
            return _facts(image)
    except Exception:  # as ``read``
        return PhotoFacts()
