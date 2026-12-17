"""Build the time part of a rotation for tests, in the shape the rotation stores.

Tests spread `**times(window(...))` where a rotation takes its times, so the stored shape of the
time part changes in this one module: each window is the weekly rule the store migration makes
of it, and the rotation holds its place outside the rules.
"""

from __future__ import annotations

from typing import Any

from custom_components.artframe_studio.models_rules import TimeRule
from custom_components.artframe_studio.models_schedule import Condition, Rotation
from custom_components.artframe_studio.storage_rotations import rules_from_windows


def window(days: list[int], start: str, end: str, album_id: str = "") -> dict[str, Any]:
    """Return one window; the album is left out when it is empty, as the panel sends it."""
    spec: dict[str, Any] = {"days": days, "start": start, "end": end}
    if album_id:
        spec["album_id"] = album_id
    return spec


def times(*windows: dict[str, Any]) -> dict[str, Any]:
    """Return the time fields of a rotation for the given windows (none: always active)."""
    rules = [TimeRule.from_dict(r) for r in rules_from_windows(list(windows), [], "albums")]
    return {"rules": rules, "outside": "hold"}


def times_payload(*windows: dict[str, Any]) -> dict[str, Any]:
    """Return the same time fields as the JSON a websocket client sends."""
    return {"rules": rules_from_windows(list(windows), [], "albums"), "outside": "hold"}


def windows_of(rotation: Rotation) -> list[dict[str, Any]]:
    """Return the weekly rules of a rotation as the windows they came from (for the oracles)."""
    return [window(r.weekdays, r.start, r.end, r.album_id) for r in rotation.rules]


def entity_condition(entity_id: str) -> list[Condition]:
    """Return the conditions of a rotation that runs only while the entity is on."""
    return [Condition(kind="entity", entity_id=entity_id, state="on")]
