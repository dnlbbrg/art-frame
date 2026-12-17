"""Titles the integration writes for a picture: place and date, or frame and day.

Pure: no Home Assistant, no clock, no file access. The caller passes the facts of every live
picture and the language, and writes back what ``plan_titles`` returns.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import PurePosixPath
import unicodedata

from .library_text import _MONTHS_DE, _MONTHS_EN

_SEPARATOR = " · "
_SUBSEC_DIGITS = 9


@dataclass(frozen=True, slots=True)
class TitleInput:
    """What a title is made from, read off one picture."""

    id: str
    title: str | None
    title_auto: bool
    original_name: str | None
    source: str
    taken_at: str | None
    taken_subsec: str | None
    place: dict[str, str] | None
    frame_name: str | None
    found_at: datetime | None
    created_at: datetime


def _nfc(text: str) -> str:
    return unicodedata.normalize("NFC", text).strip()


def is_auto_title(i: TitleInput) -> bool:
    """Return True unless a person typed the title.

    A title counts as typed unless the integration wrote it, it is empty or it is just the stem
    of the uploaded file name.
    """
    if i.title_auto or not i.title or not i.title.strip():
        return True
    if not i.original_name:
        return False
    stem = PurePosixPath(i.original_name).stem
    return _nfc(i.title) == _nfc(stem)


def _date(moment: datetime, language: str) -> str:
    if language == "de":
        return f"{moment.day}. {_MONTHS_DE[moment.month - 1]} {moment.year}"
    return f"{moment.day} {_MONTHS_EN[moment.month - 1]} {moment.year}"


def _moment(i: TitleInput) -> datetime | None:
    """Return the instant the title names: found on the frame, or taken by the camera."""
    if i.source == "frame_import":
        return i.found_at or i.created_at
    if not i.taken_at:
        return None
    try:
        return datetime.fromisoformat(i.taken_at)
    except ValueError:
        return None


def base_title(i: TitleInput, language: str) -> str | None:
    """Return the title without a time, None when the picture has no honest date.

    A frame copy has no EXIF (the cloud strips it), so it is named after the frame and the day it
    was found. Without a taken date the title stays: the upload day would be a false date.
    """
    if i.source == "starter" or (moment := _moment(i)) is None:
        return None
    date = _date(moment, language)
    if i.source == "frame_import":
        return f"{i.frame_name}{_SEPARATOR}{date}" if i.frame_name else date
    name = i.place and (i.place.get(language) or i.place.get("en") or i.place.get("de"))
    return f"{name}{_SEPARATOR}{date}" if name else date


def _timed(group: list[tuple[TitleInput, datetime]], base: str) -> dict[str, str]:
    """Give pictures sharing one base title their time: minutes, seconds, then a counter."""
    minutes = Counter(moment.strftime("%H:%M") for _, moment in group)
    order = sorted(
        group,
        key=lambda pair: (
            (pair[0].taken_subsec or "").ljust(_SUBSEC_DIGITS, "0"),
            pair[0].created_at,
            pair[0].id,
        ),
    )
    seen: Counter[str] = Counter()
    titles: dict[str, str] = {}
    for i, moment in order:
        minute, second = moment.strftime("%H:%M"), moment.strftime("%H:%M:%S")
        at = minute if minutes[minute] == 1 else second
        seen[at] += 1
        counter = f" ({seen[at]})" if seen[at] > 1 else ""
        titles[i.id] = f"{base}{_SEPARATOR}{at}{counter}"
    return titles


def plan_titles(items: list[TitleInput], language: str) -> dict[str, str]:
    """Return id to new title for every picture whose auto title would change.

    Pictures that share a base title (one place and day) all get their time. A title a person
    typed never takes part and is never changed.
    """
    by_base: defaultdict[str, list[tuple[TitleInput, datetime]]] = defaultdict(list)
    for i in items:
        base = base_title(i, language)
        moment = _moment(i)
        if base is not None and moment is not None and is_auto_title(i):
            by_base[base].append((i, moment))
    wanted: dict[str, str] = {}
    for base, group in by_base.items():
        wanted.update({group[0][0].id: base} if len(group) == 1 else _timed(group, base))
    current = {i.id: i.title for i in items}
    return {image_id: title for image_id, title in wanted.items() if current[image_id] != title}
