"""Websocket command for the daily request share."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
import probatio

from . import wire
from .const import CONF_DAILY_SHARE, DOMAIN, MAX_DAILY_SHARE, MIN_DAILY_SHARE, SHARE_STEP
from .runtime import async_notify_changed
from .websocket_common import Connection, _entry_of, _rt


def _whole_hundreds(value: int) -> int:
    """Refuse a share off the whole hundreds, as the options flow does."""
    if value % SHARE_STEP:
        raise probatio.Invalid(f"value must be a multiple of {SHARE_STEP}")
    return value


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/usage/set_share",
        probatio.Required("share"): probatio.All(
            int, probatio.Range(min=MIN_DAILY_SHARE, max=MAX_DAILY_SHARE), _whole_hundreds
        ),
    }
)
@websocket_api.require_admin
@callback
def ws_usage_set_share(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Store a new daily share in the entry options and apply it in place, without a reload.

    The bounds are the options flow's. The options listener sees the share already applied
    and does nothing more, so the panel and the options dialog end in the same state.
    """
    rt = _rt(hass)
    share = int(msg["share"])
    entry = _entry_of(hass, rt)
    hass.config_entries.async_update_entry(
        entry, options={**entry.options, CONF_DAILY_SHARE: share}
    )
    if share != rt.daily_share:
        rt.set_share(share)
        async_notify_changed(hass, "usage")
    connection.send_result(msg["id"], wire.usage(rt))
