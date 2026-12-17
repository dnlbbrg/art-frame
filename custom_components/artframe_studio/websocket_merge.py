"""Websocket commands that merge duplicate pictures or keep a pair apart."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
import probatio

from .const import DOMAIN
from .library_errors import LibraryError
from .library_merge import merge_pictures
from .websocket_common import Connection, _rt

MERGE_MAX = 12


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/merge",
        probatio.Required("image_ids"): probatio.All([str], probatio.Length(max=MERGE_MAX)),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_merge(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Merge pictures into the best of them: a person's decision clears a kept apart pair."""
    rt = _rt(hass)
    ids = list(dict.fromkeys(msg["image_ids"]))
    try:
        live = [i for i in ids if rt.library.image(i).trashed_at is None]
    except LibraryError:
        connection.send_error(msg["id"], "not_found", "Unknown picture")
        return
    if len(live) < 2:
        connection.send_error(msg["id"], "invalid_format", "Two pictures outside the trash needed")
        return
    result = await merge_pictures(hass, rt, live, auto=False)
    connection.send_result(
        msg["id"],
        {
            "keeper_id": result.keeper_id,
            "trashed_ids": result.trashed_ids,
            "held_ids": result.held_ids,
        },
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/keep_apart",
        probatio.Required("image_ids"): [str],
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_library_keep_apart(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Remember that two pictures are different ones: no merge proposes them again."""
    if len(set(msg["image_ids"])) != 2:
        connection.send_error(msg["id"], "invalid_format", "Two different pictures needed")
        return
    first, second = set(msg["image_ids"])
    try:
        await _rt(hass).library.keep_apart(first, second)
    except LibraryError:
        connection.send_error(msg["id"], "not_found", "Unknown picture")
        return
    connection.send_result(msg["id"], None)
