"""Websocket command that previews the rules of a slideshow draft."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util
import probatio

from .const import DOMAIN
from .local_zone import local_zone
from .rules_preview import rules_preview
from .websocket_common import Connection

# A year from 1000 to 2999 keeps the 42 day grid inside what a date can hold.
MONTH = r"[12][0-9]{3}-(0[1-9]|1[0-2])\Z"
PREVIEW_COUNT_DEFAULT = 5
PREVIEW_COUNT_MAX = 10


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/rotation/preview_rules",
        probatio.Required("rules"): list,
        probatio.Required("source"): probatio.In(["albums", "library", "frame"]),
        probatio.Required("month"): probatio.Match(MONTH),
        probatio.Optional("outside", default="hold"): probatio.In(["hold", "source"]),
        probatio.Optional("count", default=PREVIEW_COUNT_DEFAULT): probatio.All(
            int, probatio.Range(min=1, max=PREVIEW_COUNT_MAX)
        ),
    }
)
@websocket_api.require_admin
@callback
def ws_rotation_preview_rules(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Answer the next times, each rule's facts and the month grid for the draft; stores nothing."""
    connection.send_result(
        msg["id"],
        rules_preview(
            msg["rules"],
            msg["source"],
            msg["month"],
            msg["count"],
            outside=msg["outside"],
            now=dt_util.now(),
            zone=local_zone(),
        ),
    )
