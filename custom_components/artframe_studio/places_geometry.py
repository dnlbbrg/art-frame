"""Wall geometry: frame sizes in photo fractions and the free-spot placement solver."""

from __future__ import annotations

from collections.abc import Iterable
import math

from .frame_specs import OUTER_MM, outer_mm
from .models import FrameInfo

# The wall photo is drawn 3 : 2. A default slot is a box of the 13.3 in Gen 2 upright (the frame
# the manifest slots were laid out for): a slot of width w (photo width fraction) is
# w * SLOT_HEIGHT tall in photo height fractions (panel wall/geometry.ts). Only its centre is used:
# frames hang there at their real size.
PHOTO_ASPECT = 3 / 2
_SLOT_W, _SLOT_H = sorted(OUTER_MM[2]["13.3"])
SLOT_HEIGHT = PHOTO_ASPECT * (_SLOT_H / _SLOT_W)

Slot = tuple[float, float, float]
# left, top, width in photo widths, height in photo heights
Box = tuple[float, float, float, float]
# Room an automatically placed frame keeps from every other frame, in photo widths (and as many
# millimetres across in height).
GAP = 0.02
# What rounding to four places may take off a gap or push over an area's edge.
SLACK = 2e-4
EPS = 1e-9
# An own photo has no free areas: all of it is free.
WHOLE_PHOTO: tuple[Box, ...] = ((0.0, 0.0, 1.0, 1.0),)


def _height(width: float, fw: float, fh: float) -> float:
    """Height in photo heights of a frame `width` photo widths wide (heightFor in the panel)."""
    return width * PHOTO_ASPECT * (fh / fw)


def _loose_block(count: int) -> list[Slot]:
    """Return a centred block of rows at mid height, for a photo without slots."""
    # shortcut: an own photo has no known furniture, so the block may cover some; upgrade when
    # an upload can carry free wall slots
    cols = min(count, max(4, math.ceil(math.sqrt(count))))
    rows = math.ceil(count / cols)
    gap = 0.03
    gap_y = gap * PHOTO_ASPECT
    width = min(
        0.1, 0.9 / cols - gap, (0.9 - gap_y * (rows - 1)) / rows / _height(1, _SLOT_W, _SLOT_H)
    )
    height = _height(width, _SLOT_W, _SLOT_H)
    top = 0.5 - (rows * height + (rows - 1) * gap_y) / 2
    cells: list[Slot] = []
    for i in range(count):
        row = i // cols
        in_row = min(cols, count - row * cols)
        left = 0.5 - (in_row * width + (in_row - 1) * gap) / 2
        cells.append((left + (i % cols) * (width + gap), top + row * (height + gap_y), width))
    return cells


def _round4(value: float) -> float:
    """Round half up to four places, like Math.round in the panel (Python rounds half to even)."""
    return math.floor(value * 10_000 + 0.5) / 10_000


def _size(frame: FrameInfo, wall_mm: float) -> tuple[float, float]:
    """Width (photo widths) and height (photo heights) of a frame at its real size on the wall."""
    fw, fh = outer_mm(frame)
    width = fw / wall_mm
    return width, _height(width, fw, fh)


def _areas(entries: Iterable[dict[str, float]]) -> tuple[Box, ...]:
    """Return a background's free areas (manifest `free_areas`); an own photo is free all over."""
    boxes = tuple((a["x"], a["y"], a["w"], a["h"]) for a in entries)
    return boxes or WHOLE_PHOTO


def _clear(a: Box, b: Box) -> bool:
    """Whether two frames keep the gap between them, side by side or one above the other."""
    gap_y = GAP * PHOTO_ASPECT
    return (
        a[0] + a[2] + GAP <= b[0] + SLACK
        or b[0] + b[2] + GAP <= a[0] + SLACK
        or a[1] + a[3] + gap_y <= b[1] + SLACK
        or b[1] + b[3] + gap_y <= a[1] + SLACK
    )


def _inside(box: Box, area: Box) -> bool:
    return (
        box[0] >= area[0] - SLACK
        and box[1] >= area[1] - SLACK
        and box[0] + box[2] <= area[0] + area[2] + SLACK
        and box[1] + box[3] <= area[1] + area[3] + SLACK
    )


def _fits(box: Box, areas: Iterable[Box], placed: Iterable[Box]) -> bool:
    """Whether a frame hangs fully inside one free area and clear of every placed frame."""
    return any(_inside(box, a) for a in areas) and all(_clear(box, o) for o in placed)


def _on_photo(value: float, size: float) -> float:
    return min(max(0.0, 1.0 - size), max(0.0, value))


def _between(value: float, low: float, high: float) -> float:
    return min(max(low, high), max(low, value))


def _quantum(value: float) -> float:
    """Round an area to millionths, so float noise never decides between two spots."""
    return math.floor(value * 1_000_000 + 0.5) / 1_000_000


def _shared(a: Box, b: Box) -> float:
    """Area two boxes share."""
    w = min(a[0] + a[2], b[0] + b[2]) - max(a[0], b[0])
    h = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
    return w * h if w > 0 and h > 0 else 0.0


def _covered(box: Box, areas: Iterable[Box]) -> float:
    """Area of the box that lies on free wall (areas may overlap, each part counts once)."""
    clips = [
        (
            max(box[0], a[0]),
            max(box[1], a[1]),
            min(box[0] + box[2], a[0] + a[2]),
            min(box[1] + box[3], a[1] + a[3]),
        )
        for a in areas
    ]
    clips = [c for c in clips if c[2] > c[0] and c[3] > c[1]]
    xs = sorted({v for c in clips for v in (c[0], c[2])})
    ys = sorted({v for c in clips for v in (c[1], c[3])})
    total = 0.0
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if any(c[0] <= cx <= c[2] and c[1] <= cy <= c[3] for c in clips):
                total += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])
    return total


def _free_spot(box: Box, placed: list[Box], areas: tuple[Box, ...]) -> tuple[Box, bool]:
    """Return the nearest spot on free wall clear of every placed frame, and whether one exists.

    The frame wants its own spot (kept on the photo). The nearest spot in an area has each side
    where the frame wants it, on the area's edge or a gap away from a placed frame's edge, so
    only those spots are tried. Ties go to the higher, then the further left spot. Without any
    such spot the frame first stays the gap clear of every other frame (frames never overlap),
    then covers the least wall outside the free areas, then the nearest. Only when no spot on the
    photo stays clear does it take the least overlap with other frames. Same rule as freeSpot in
    the panel.
    """
    x, y, w, h = box
    x0, y0 = _on_photo(x, w), _on_photo(y, h)
    here = (x0, y0, w, h)
    if _fits(here, areas, placed):
        return here, True
    gap_y = GAP * PHOTO_ASPECT
    beside = [v for o in placed for v in (o[0] - w - GAP, o[0] + o[2] + GAP)]
    above = [v for o in placed for v in (o[1] - h - gap_y, o[1] + o[3] + gap_y)]

    def dist(left: float, top: float) -> float:
        dx, dy = left - x0, (top - y0) / PHOTO_ASPECT
        return math.sqrt(dx * dx + dy * dy)

    best: tuple[tuple[float, float, float], Box] | None = None
    for a in areas:
        if w > a[2] + EPS or h > a[3] + EPS:
            continue
        right, bottom = a[0] + a[2] - w, a[1] + a[3] - h
        xs = [_between(x0, a[0], right), a[0], right, *beside]
        ys = [_between(y0, a[1], bottom), a[1], bottom, *above]
        for top in ys:
            for left in xs:
                spot = (left, top, w, h)
                if not _fits(spot, (a,), placed):
                    continue
                key = (dist(left, top), top, left)
                if best is None or key < best[0]:
                    best = (key, spot)
    if best:
        return best[1], True
    xs = [x0, 0.0, 1.0 - w, *(v for a in areas for v in (a[0], a[0] + a[2] - w)), *beside]
    ys = [y0, 0.0, 1.0 - h, *(v for a in areas for v in (a[1], a[1] + a[3] - h)), *above]
    worst: tuple[tuple[int, float, float, float, float, float], Box] | None = None
    for top in ys:
        for left in xs:
            if left < -EPS or top < -EPS or left + w > 1 + EPS or top + h > 1 + EPS:
                continue
            spot = (left, top, w, h)
            off_wall = _quantum(w * h - _covered(spot, areas))
            on_frames = _quantum(sum(_shared(spot, o) for o in placed))
            apart = 0 if all(_clear(spot, o) for o in placed) else 1
            rank = (apart, on_frames, off_wall, dist(left, top), top, left)
            if worst is None or rank < worst[0]:
                worst = (rank, spot)
    return (worst[1] if worst else here), False


def _order(sizes: list[tuple[float, float]], areas: tuple[Box, ...]) -> list[int]:
    """Return the order frames choose their spots in: the one with the least room first.

    A frame's room is how far it can move inside the free areas that hold it (the area of the
    spots its top left corner can take, summed over those areas). A frame no area holds goes
    last, so it never takes a spot another frame needs. Ties go to the wider, then the taller
    frame, then the list order. Same rule as placeOrder in the panel.
    """

    def key(i: int) -> tuple[bool, float, float, float]:
        w, h = sizes[i]
        holding = [a for a in areas if _holds(a, w, h)]
        room = _quantum(sum((a[2] - w) * (a[3] - h) for a in holding))
        return (not holding, room, -w, -h)

    return sorted(range(len(sizes)), key=key)


def _holds(area: Box, w: float, h: float) -> bool:
    return w <= area[2] + EPS and h <= area[3] + EPS


def _settle(
    boxes: list[Box], movable: list[bool], areas: tuple[Box, ...]
) -> tuple[list[Box], list[bool]]:
    """Keep the fixed boxes and fit the movable ones to free wall; frames are never shrunk.

    First every movable frame whose spot (kept on the photo) already lies on free wall clear of
    the fixed frames and of every other frame's spot stays there, and the rest move to their
    nearest free spot in _order. When that leaves a frame off free wall, all movable frames
    move in _order instead, and the pass that leaves fewer frames off free wall wins (the first
    on a tie). Returns the boxes in their order and whether each found free wall (a fixed box
    always does). Same rule as settle in the panel.
    shortcut: two passes in one order; a wall where the frames only fit in another order leaves
    a frame off free wall, upgrade to a search over orders when such a wall shows up.
    shortcut: frames without free wall pick their spots one by one, so on a photo almost full of
    them (four 31.5 in on the 2 m dining room) two can overlap although a tight grid would keep
    them apart; upgrade to a packing search when a real wall needs it
    """
    first = _settle_pass(boxes, movable, areas, keep=True)
    if all(first[1]):
        return first
    second = _settle_pass(boxes, movable, areas, keep=False)
    return second if second[1].count(False) < first[1].count(False) else first


def _settle_pass(
    boxes: list[Box], movable: list[bool], areas: tuple[Box, ...], keep: bool
) -> tuple[list[Box], list[bool]]:
    placed = [b for b, m in zip(boxes, movable, strict=True) if not m]
    out = list(boxes)
    found = [True] * len(boxes)
    moving = [i for i, m in enumerate(movable) if m]
    if keep:
        here = {
            i: (
                _on_photo(boxes[i][0], boxes[i][2]),
                _on_photo(boxes[i][1], boxes[i][3]),
                boxes[i][2],
                boxes[i][3],
            )
            for i in moving
        }
        kept = [
            i
            for i in moving
            if _fits(here[i], areas, [*placed, *(here[j] for j in moving if j != i)])
        ]
        for i in kept:
            out[i] = here[i]
        placed.extend(here[i] for i in kept)
        moving = [i for i in moving if i not in kept]
    for k in _order([(boxes[i][2], boxes[i][3]) for i in moving], areas):
        i = moving[k]
        out[i], found[i] = _free_spot(boxes[i], placed, areas)
        placed.append(out[i])
    return out, found
