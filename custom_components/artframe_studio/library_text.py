"""Search text helpers of the library: folding, day labels, file name words."""

from __future__ import annotations

from collections.abc import Mapping
from datetime import datetime
from pathlib import PurePosixPath
import unicodedata

from homeassistant.util import dt as dt_util

from .models import Album, LibraryImage

# What the panel shows for a picture without a title (common.untitled in de.json and en.json).
UNTITLED_LABELS = ("Bild ohne Titel", "Untitled image")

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


def search_text(
    image: LibraryImage, albums: Mapping[str, Album], frame_names: Mapping[str, str]
) -> str:
    """Return, folded, everything the panel shows or the user typed about an image.

    That is the title (an untitled image reads as the panel's untitled label and its day),
    the original file name, description, tags, album names, the credit line in both panel
    languages and the names of the frames the picture was found on.
    """
    title = image.title or "\n".join([*UNTITLED_LABELS, *date_labels(image.created_at)])
    rest = [title, image.description or "", *image.tags]
    if image.original_name:
        rest.append(_name_words(image.original_name))
    rest += [albums[a].name for a in image.albums if a in albums]
    if credit := image.credit:
        rest += [
            f"Foto: {credit.name} auf {credit.site}",
            f"Photo: {credit.name} on {credit.site}",
        ]
    rest += [frame_names[o.device_id] for o in image.origins if o.device_id in frame_names]
    return fold("\n".join(rest))
