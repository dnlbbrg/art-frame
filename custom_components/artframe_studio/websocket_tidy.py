"""Websocket command library/tidy: look at, run, stop and read the one-time library tidy."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
import probatio

from .const import DOMAIN
from .websocket_common import Connection, _rt, _sign

ERR_NOT_READY = "not_ready"


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/tidy",
        probatio.Optional("action", default="status"): probatio.In(
            ["status", "check", "apply", "stop"]
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_tidy(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Start, stop or read the tidy; the run goes on in the background, the answer is its status.

    ``check`` and ``apply`` while a run is active, and ``stop`` when none is, answer the status
    unchanged. ``stop`` answers once the pictures in hand are done.
    """
    if (tidy := _rt(hass).tidy) is None:
        connection.send_error(msg["id"], ERR_NOT_READY, "The library tidy has not started yet")
        return
    match msg["action"]:
        case "check":
            await tidy.check()
        case "apply":
            await tidy.apply()
        case "stop":
            await tidy.stop()
    connection.send_result(msg["id"], tidy.status(_sign(hass, connection)))
