"""Test support: a SleepManager on its own stores for tests that build a RotationScheduler."""

from __future__ import annotations

from collections.abc import Callable, Iterable
import itertools
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from custom_components.artframe_studio.sleep import SleepManager

_keys = itertools.count(1)


def make_sleep(
    hass: HomeAssistant,
    rotations_store: Store[dict[str, Any]],
    places: Any,
    frames: Callable[[], Iterable[str]] | Iterable[str] = (),
    **kw: Any,
) -> SleepManager:
    """Build a SleepManager that reads the given rotation store and knows the given frames.

    The caller awaits `async_load()` when a test needs the quiet hours migration or stored plans;
    the scheduler alone does not. `is_away` and `watch_presence` wire Niemand zu Hause.
    """
    names = frames if callable(frames) else (lambda: list(frames))
    return SleepManager(
        hass,
        Store(hass, 1, f"artframe_studio.sleep_test_{next(_keys)}"),
        rotations_store,
        places,
        names,
        **kw,
    )
