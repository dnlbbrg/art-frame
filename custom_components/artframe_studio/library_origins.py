"""The frame origins of a library picture: one record per place on a frame."""

from __future__ import annotations

from .models import FrameOrigin


def with_origin(origins: list[FrameOrigin], origin: FrameOrigin | None) -> list[FrameOrigin]:
    """Return origins plus origin, one per picture of a frame (see ``FrameOrigin.same_place``).

    A record of a place already known fills in what the known one lacks (the album id).
    """
    if origin is None:
        return origins
    for i, known in enumerate(origins):
        if known.same_place(origin):
            merged = known.merged_with(origin)
            return origins if merged == known else [*origins[:i], merged, *origins[i + 1 :]]
    return [*origins, origin]


def collapse_origins(origins: list[FrameOrigin]) -> list[FrameOrigin]:
    """Return origins with every place once (repairs records from before the identity)."""
    out: list[FrameOrigin] = []
    for origin in origins:
        out = with_origin(out, origin)
    return out
