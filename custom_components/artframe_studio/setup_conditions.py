"""Setup of the stores and workers that decide when a frame may change: sleep and conditions."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.importlib import async_import_module
from homeassistant.helpers.storage import Store

from .conditions import ConditionEngine
from .models import FrameInfo
from .storage import VersionedStore

if TYPE_CHECKING:
    from .places import Places
    from .sleep import SleepManager


async def make_sleep_and_conditions(
    hass: HomeAssistant, places: Places, frames: dict[str, FrameInfo]
) -> tuple[Store[dict[str, Any]], SleepManager, ConditionEngine]:
    """Return the rotation store, the sleep manager and the condition engine.

    The sleep manager migrates the old quiet hours out of the rotation store and asks the engine
    whether nobody is home. The scheduler wires the engine to itself and loads it.
    """
    sleep_mod = await async_import_module(hass, f"{__package__}.sleep")
    rotations_store: Store[dict[str, Any]] = VersionedStore(hass, "rotations", atomic_writes=True)
    engine = ConditionEngine(
        hass, VersionedStore(hass, "presence", atomic_writes=True), lambda _ids: None
    )
    sleep = sleep_mod.SleepManager(
        hass,
        VersionedStore(hass, "sleep", atomic_writes=True),
        rotations_store,
        places,
        frames.keys,
        is_away=engine.presence_away,
        watch_presence=engine.watch_presence,
    )
    return rotations_store, sleep, engine
