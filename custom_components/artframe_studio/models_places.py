"""Data model of the walls: a place with a background and the frames hung on it."""

from __future__ import annotations

from dataclasses import dataclass

from .serializable import Serializable


@dataclass(frozen=True, slots=True)
class Placement(Serializable):
    """A frame on a place's background, coordinates relative 0..1."""

    device_id: str
    x: float
    y: float
    width: float
    # Legacy and ignored for display: the frame's own mounting is the source of truth for its
    # orientation on every wall. Kept so stored places still load.
    rotation: int = 0


@dataclass(frozen=True, slots=True)
class Place(Serializable):
    """A wall or room with a background and frames on it."""

    id: str
    name: str
    background_id: str
    placements: list[Placement]
    order: int = 0
    # True for the overview, the place that always holds every frame: its name stays empty and
    # the panel shows "Übersicht" or "Overview" in the viewer's language. It is never renamed
    # or deleted.
    default_name: bool = False
    # Millimetres of wall the photo width shows: the one scale every frame on it is drawn at.
    # A shipped photo's width comes from its manifest entry. None for an own photo saved before
    # it existed; the panel then takes the first placement's scale.
    wall_width_mm: float | None = None
    # True once the user set the wall width by hand: a shipped photo then keeps it instead of
    # the manifest width.
    wall_width_set: bool = False
    # True once the frames on a shipped photo were fitted to its free areas (places.refit does it
    # once for a place stored before free areas existed; a new place starts fitted).
    free_areas_fit: bool = False
