"""The real frames: size classes, factory colours and outer sizes in millimetres.

Mirror of the panel's frontend/src/data/frame-specs.ts. Sources for every number: the vendor's
support articles, product pages and press. No API reports size or colour, so both
are per-frame settings; None means never set and resolves to the factory state.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from .models import FrameInfo

SIZE_CLASSES: dict[int, tuple[str, ...]] = {1: ("7.3", "13.3", "31.5"), 2: ("7.1", "13.3", "31.5")}
ALL_SIZE_CLASSES = ("7.1", "7.3", "13.3", "31.5")
# "other" is a swapped frame (a Gen 1 in an IKEA RÖDALM, a printed Gen 2 frame) of unknown colour.
FRAME_COLORS = ("black", "walnut", "other")
FACTORY_COLOR = {1: "black", 2: "walnut"}
DEFAULT_SIZE = "13.3"
# Outer frame, mm, landscape (long side first).
OUTER_MM: dict[int, dict[str, tuple[int, int]]] = {
    1: {"7.3": (250, 200), "13.3": (410, 310), "31.5": (910, 610)},
    2: {"7.1": (208, 172), "13.3": (335, 267), "31.5": (761, 456)},
}
# What you see of the picture, mm, landscape: Gen 1 the mat opening, Gen 2 the display area.
WINDOW_MM: dict[int, dict[str, tuple[int, int]]] = {
    1: {"7.3": (154, 90), "13.3": (266, 198), "31.5": (690, 385)},
    2: {"7.1": (142, 106), "13.3": (269, 201), "31.5": (695, 390)},
}


def generation_of(frame: FrameInfo) -> int:
    """Return 1 or 2; an unknown model is drawn as the current generation."""
    return 1 if frame.generation == 1 else 2


def colors_for(generation: int) -> tuple[str, ...]:
    """Return the frame colours a generation can wear: its factory colour or a swapped frame."""
    return (FACTORY_COLOR[generation], "other")


def size_of(frame: FrameInfo) -> str:
    """Return the frame's size class, the default while it was never set."""
    gen = generation_of(frame)
    return frame.size_class if frame.size_class in SIZE_CLASSES[gen] else DEFAULT_SIZE


def color_of(frame: FrameInfo) -> str:
    """Return the frame's colour, the factory colour while it was never set."""
    gen = generation_of(frame)
    return frame.frame_color if frame.frame_color in colors_for(gen) else FACTORY_COLOR[gen]


def outer_mm(frame: FrameInfo) -> tuple[int, int]:
    """Return the outer width and height in mm as the frame hangs (0 and 180 portrait).

    A swapped frame ("other") is drawn as an outline right around the picture: its window.
    """
    table = WINDOW_MM if color_of(frame) == "other" else OUTER_MM
    w, h = table[generation_of(frame)][size_of(frame)]
    return (h, w) if frame.orientation == "portrait" else (w, h)


def resolved(frame: FrameInfo) -> dict[str, Any]:
    """Return size and colour as the panel draws them, and whether the owner set them."""
    return {
        "size_class": size_of(frame),
        "size_class_set": frame.size_class is not None,
        "frame_color": color_of(frame),
        "frame_color_set": frame.frame_color is not None,
    }
