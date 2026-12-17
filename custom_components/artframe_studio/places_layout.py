"""Where frames hang on a wall: default placements, rescaling and joining the overview."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import replace
import logging
from typing import Any

from .frame_specs import outer_mm
from .models import FrameInfo, log_id
from .models_places import Placement
from .places_geometry import (
    _SLOT_H,
    _SLOT_W,
    WHOLE_PHOTO,
    Box,
    Slot,
    _fits,
    _free_spot,
    _height,
    _loose_block,
    _order,
    _round4,
    _settle,
    _size,
)

_LOGGER = logging.getLogger(__name__)


def _report(device_ids: Iterable[str], found: Iterable[bool]) -> None:
    for device_id, ok in zip(device_ids, found, strict=True):
        if not ok:
            _LOGGER.info(
                "No free wall for frame %s: it hangs where it covers the least", log_id(device_id)
            )


def _default_placements(
    members: list[FrameInfo],
    slots: list[dict[str, Any]],
    wall_mm: float,
    areas: tuple[Box, ...] = WHOLE_PHOTO,
) -> list[Placement]:
    """Hang every frame at its real size on free wall, the least free frames on the first slots.

    The wall's scale is its photo's width (`wall_mm`), never the frames'. Slots are the wanted
    centres: the frame with the least room (_order) wants the first slot's centre, the next one the
    second, frames beyond the slots start on the slots again from the first. In that order each
    frame hangs on the nearest spot fully inside one free area and clear of the frames before it
    (_free_spot). A photo without slots gets a centred block. Same rule as slotPlacements in the
    panel.
    """
    if not members:
        return []
    cells: list[Slot] = (
        [(s["x"], s["y"], s["width"]) for s in slots] if slots else _loose_block(len(members))
    )
    sizes = [_size(frame, wall_mm) for frame in members]
    order = _order(sizes, areas)
    boxes: list[Box] = [(0.0, 0.0, 0.0, 0.0)] * len(members)
    for rank, i in enumerate(order):
        x, y, slot_w = cells[rank % len(cells)]
        w, h = sizes[i]
        slot_h = _height(slot_w, _SLOT_W, _SLOT_H)
        boxes[i] = (x + slot_w / 2 - w / 2, y + slot_h / 2 - h / 2, w, h)
    settled, found = _settle(boxes, [True] * len(boxes), areas)
    _report((f.device_id for f in members), found)
    return [
        Placement(device_id=f.device_id, x=_round4(b[0]), y=_round4(b[1]), width=_round4(b[2]))
        for f, b in zip(members, settled, strict=True)
    ]


def _at_wall_scale(
    placements: list[Placement],
    frames: dict[str, FrameInfo],
    wall_mm: float,
    rescaled: bool,
    areas: tuple[Box, ...] = WHOLE_PHOTO,
) -> list[Placement]:
    """Every known frame at its real size on the wall's scale.

    A frame whose width is not its real one (its size, frame or orientation changed), or every
    known frame with `rescaled` (the wall's scale changed, or the place is fitted to its free
    areas once), keeps its centre where that spot lies inside a free area and clear of the
    frames that stay, else moves to the nearest such spot (_free_spot), in _order. A frame
    this place does not know stays as it is. Same rule as atWallScale in the panel.
    """
    boxes: list[Box] = []
    movable: list[bool] = []
    for p in placements:
        frame = frames.get(p.device_id)
        fw, fh = outer_mm(frame) if frame else (_SLOT_W, _SLOT_H)
        old_h = _height(p.width, fw, fh)
        if frame is None:
            boxes.append((p.x, p.y, p.width, old_h))
            movable.append(False)
            continue
        w, h = _size(frame, wall_mm)
        move = rescaled or abs(w - p.width) > 1e-4
        cx, cy = p.x + p.width / 2, p.y + old_h / 2
        boxes.append((cx - w / 2, cy - h / 2, w, h) if move else (p.x, p.y, p.width, old_h))
        movable.append(move)
    settled, found = _settle(boxes, movable, areas)
    _report((p.device_id for p in placements), found)
    return [
        replace(p, x=_round4(b[0]), y=_round4(b[1]), width=_round4(b[2])) if move else p
        for p, b, move in zip(placements, settled, movable, strict=True)
    ]


def _join(
    placements: list[Placement],
    frames: list[FrameInfo],
    slots: list[dict[str, Any]],
    wall_mm: float,
    areas: tuple[Box, ...],
) -> list[Placement]:
    """Every frame of the integration on the overview: a gone frame leaves, a new one joins.

    Frames that stay keep their spot. A new frame wants the centre of the first slot it fits on
    free wall clear of every frame (the photo's slots in order, else the centred block of all
    frames), else the next slot in turn, and hangs on the nearest free spot from there
    (_free_spot).
    """
    by_id = {f.device_id: f for f in frames}
    out = [p for p in placements if p.device_id in by_id]
    here = {p.device_id for p in out}
    new = [f for f in frames if f.device_id not in here]
    if not new:
        return out
    placed: list[Box] = []
    for p in out:
        fw, fh = outer_mm(by_id[p.device_id])
        placed.append((p.x, p.y, p.width, _height(p.width, fw, fh)))
    cells: list[Slot] = (
        [(s["x"], s["y"], s["width"]) for s in slots] if slots else _loose_block(len(frames))
    )
    for frame in new:
        w, h = _size(frame, wall_mm)
        wanted = [
            (x + sw / 2 - w / 2, y + _height(sw, _SLOT_W, _SLOT_H) / 2 - h / 2, w, h)
            for x, y, sw in cells
        ]
        start = next((b for b in wanted if _fits(b, areas, placed)), wanted[len(out) % len(cells)])
        spot, found = _free_spot(start, placed, areas)
        _report([frame.device_id], [found])
        placed.append(spot)
        out.append(
            Placement(
                device_id=frame.device_id,
                x=_round4(spot[0]),
                y=_round4(spot[1]),
                width=_round4(spot[2]),
            )
        )
    return out
