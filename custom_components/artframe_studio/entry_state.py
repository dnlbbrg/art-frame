"""Whether the config entry is still on its way to a runtime."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import CoreState, HomeAssistant

from .const import DOMAIN
from .runtime import async_find_runtime

# An enabled entry in one of these states is on its way to LOADED (setup, reload, setup retry).
_STARTING = frozenset(
    {
        ConfigEntryState.SETUP_IN_PROGRESS,
        ConfigEntryState.SETUP_RETRY,
        ConfigEntryState.UNLOAD_IN_PROGRESS,
    }
)


def async_is_starting(hass: HomeAssistant) -> bool:
    """Return True while no runtime exists yet but an enabled entry is still being set up.

    NOT_LOADED only counts until Home Assistant runs: after that it stays so for good when a
    dependency failed, and the panel must say "not set up" instead of waiting.
    """
    if async_find_runtime(hass) is not None:
        return False
    return any(
        entry.disabled_by is None
        and (
            entry.state in _STARTING
            or (entry.state is ConfigEntryState.NOT_LOADED and hass.state is not CoreState.running)
        )
        for entry in hass.config_entries.async_entries(DOMAIN)
    )
