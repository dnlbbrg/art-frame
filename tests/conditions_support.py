"""Test support: a ConditionEngine on its own store, and fake persons, for scheduler tests."""

from __future__ import annotations

from collections.abc import Callable
import itertools
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from custom_components.artframe_studio.conditions import ConditionEngine
from custom_components.artframe_studio.models_schedule import Condition

_keys = itertools.count(1)

# The entity the scheduler tests gate a slideshow on.
ONLY_WHEN = "binary_sensor.someone_home"


def make_engine(
    hass: HomeAssistant, on_change: Callable[[set[str]], None] | None = None
) -> ConditionEngine:
    """Build an engine on a store of its own; the caller awaits `async_load()` or hands it to a
    scheduler, whose `load()` does.
    """
    store: Store[dict[str, Any]] = Store(hass, 1, f"artframe_studio.presence_test_{next(_keys)}")
    return ConditionEngine(hass, store, on_change or (lambda _ids: None))


def presence(state: str = "home", persons: list[str] | None = None) -> list[Condition]:
    """Return the conditions of a rotation that runs while someone is home (or all are away)."""
    return [Condition(kind="presence", persons=persons or [], state=state)]  # type: ignore[arg-type]
