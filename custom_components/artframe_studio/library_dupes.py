"""Near duplicates: when two pictures are the same one, which of a group stays. Pure, no I/O."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from itertools import combinations
from typing import TYPE_CHECKING

from .const import FRAME_IMPORT_SOURCE
from .library_intake import look_distance

if TYPE_CHECKING:
    from .models import LibraryImage

# Of 256 bits. Measured on a real library: the same picture 0 to 3, different pictures 40 and more.
NEAR_MAX_DISTANCE = 10


@dataclass(frozen=True, slots=True)
class DupeInput:
    """What the duplicate rule reads of one picture."""

    id: str
    look: str | None
    taken_at: str | None
    taken_subsec: str | None
    frame_copy: bool
    edited: bool
    pixels: int
    created_at: datetime


def dupe_input(image: LibraryImage) -> DupeInput:
    """Return the facts of a library picture the duplicate rule needs."""
    return DupeInput(
        id=image.id,
        look=image.look,
        taken_at=image.taken_at,
        taken_subsec=image.taken_subsec,
        frame_copy=image.source == FRAME_IMPORT_SOURCE,
        edited=bool(
            image.edit is not None or image.adjustments or tuple(image.focal) != (0.5, 0.5)
        ),
        pixels=image.width * image.height,
        created_at=image.created_at,
    )


def near(a: DupeInput, b: DupeInput, apart: set[tuple[str, str]]) -> int | None:
    """Return the look distance when two pictures are near duplicates, else None.

    Both need a look within ``NEAR_MAX_DISTANCE`` bits and must not be kept apart. When both
    carry a capture time (and sub-second digits) these are equal: burst shots of a camera look
    alike but differ in time, while the same photo uploaded twice carries one time. A frame copy
    has no EXIF, so it is judged by the look alone.
    """
    if a.id == b.id or not a.look or not b.look or (min(a.id, b.id), max(a.id, b.id)) in apart:
        return None
    if a.taken_at and b.taken_at and a.taken_at != b.taken_at:
        return None
    if a.taken_subsec and b.taken_subsec and a.taken_subsec != b.taken_subsec:
        return None
    distance = look_distance(a.look, b.look)
    return distance if distance <= NEAR_MAX_DISTANCE else None


def keeper_key(item: DupeInput) -> tuple[bool, bool, int, datetime, str]:
    """Sort key of the keeper order: the smallest key stays."""
    return (item.frame_copy, not item.edited, -item.pixels, item.created_at, item.id)


def keeper_order(items: list[DupeInput]) -> list[DupeInput]:
    """Return the pictures best first: not a frame copy, edited, more pixels, older, smaller id."""
    return sorted(items, key=keeper_key)


def groups(items: list[DupeInput], apart: set[tuple[str, str]]) -> list[list[str]]:
    """Return groups of near duplicates, each best first; a group is complete.

    Greedy over the near pairs, closest first: a picture joins a group only when it is near every
    member, so a chain A near B near C with A far from C never puts A and C together.

    shortcut: every pair is compared (quadratic), fine to a few thousand pictures; bucket by the
    first bits of the look when a library grows past that.
    """
    pairs = sorted(
        (d, a.id, b.id) for a, b in combinations(items, 2) if (d := near(a, b, apart)) is not None
    )
    by_id = {i.id: i for i in items}
    members: list[list[DupeInput]] = []
    where: dict[str, list[DupeInput]] = {}
    for _distance, first, second in pairs:
        a, b = by_id[first], by_id[second]
        if first not in where and second not in where:
            members.append(group := [a, b])
            where[first] = where[second] = group
        elif (first in where) != (second in where):
            joined, group = (b, where[first]) if first in where else (a, where[second])
            if all(near(joined, m, apart) is not None for m in group):
                group.append(joined)
                where[joined.id] = group
    return [[i.id for i in keeper_order(group)] for group in members]
