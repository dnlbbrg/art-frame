"""Describe the sleep events in the logbook."""

from __future__ import annotations

from collections.abc import Callable

from homeassistant.components.logbook import LOGBOOK_ENTRY_MESSAGE, LOGBOOK_ENTRY_NAME
from homeassistant.core import Event, HomeAssistant, callback

from .const import DOMAIN, EVENT_SEND_HELD, EVENT_SLEEP_ENDED
from .runtime import async_find_runtime
from .texts import server_text


@callback
def async_describe_events(
    hass: HomeAssistant,
    async_describe_event: Callable[[str, str, Callable[[Event], dict[str, str]]], None],
) -> None:
    """Describe sleep_ended and send_held.

    sleep_ended: a frame that woke after skipping planned changes. send_held: an automation's
    picture or step that nobody home held back.

    shortcut: the logbook cannot leave one event of a described type out, so a wake that
    skipped nothing gets the plain line without a count. Upgrade if Home Assistant gains a way
    to hide single entries.
    """

    @callback
    def describe(event: Event) -> dict[str, str]:
        device_id = str(event.data.get("device_id"))
        runtime = async_find_runtime(hass)
        frame = runtime.frames.get(device_id) if runtime else None
        name = frame.name if frame else device_id
        skipped = int(event.data.get("skipped") or 0)
        if skipped > 0:
            message = server_text(hass, "logbook_slept_skipped", skipped=skipped)
        else:
            message = server_text(hass, "logbook_slept")
        return {LOGBOOK_ENTRY_NAME: name, LOGBOOK_ENTRY_MESSAGE: message}

    @callback
    def describe_held(event: Event) -> dict[str, str]:
        device_id = str(event.data.get("device_id"))
        runtime = async_find_runtime(hass)
        frame = runtime.frames.get(device_id) if runtime else None
        return {
            LOGBOOK_ENTRY_NAME: frame.name if frame else device_id,
            LOGBOOK_ENTRY_MESSAGE: server_text(hass, "logbook_held_nobody_home"),
        }

    async_describe_event(DOMAIN, EVENT_SLEEP_ENDED, describe)
    async_describe_event(DOMAIN, EVENT_SEND_HELD, describe_held)
