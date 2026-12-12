"""Search text helpers of the library: folding, day labels, file name words."""

from __future__ import annotations

from datetime import datetime
from pathlib import PurePosixPath
import unicodedata

from homeassistant.util import dt as dt_util

_MONTHS_DE = (
    "Januar",
    "Februar",
    "März",
    "April",
    "Mai",
    "Juni",
    "Juli",
    "August",
    "September",
    "Oktober",
    "November",
    "Dezember",
)
_MONTHS_EN = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)


def fold(text: str) -> str:
    """Return text without case or accents for search: "Hügel" is "hugel", "Straße" "strasse".

    An underscore reads as a space, so "IMG_0042" is found as "img 0042".
    """
    plain = unicodedata.normalize("NFKD", text.casefold())
    return "".join(c for c in plain if not unicodedata.combining(c)).replace("_", " ")


def date_labels(moment: datetime) -> tuple[str, str]:
    """Return the day as the panel's image viewer prints it: "4. März" and "March 4"."""
    local = dt_util.as_local(moment)
    month = local.month - 1
    return f"{local.day}. {_MONTHS_DE[month]}", f"{_MONTHS_EN[month]} {local.day}"


def _name_words(original_name: str) -> str:
    """Return the folders and the stem of an original file name or media path."""
    path = PurePosixPath(original_name)
    return " ".join([*path.parent.parts, path.stem])
