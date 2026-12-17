"""Websocket commands for places, wall photos and frame placements."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import probatio

from . import wire
from .const import BACKGROUND_NAME_MAX, DOMAIN, PLACE_NAME_MAX
from .models import MOUNTINGS
from .models_places import Placement
from .place_targets import drop_place_targets
from .runtime import async_notify_changed
from .websocket_common import Connection, _fields, _require_frame, _rt, _sign

_PLACEMENT = probatio.Schema(
    {
        probatio.Required("device_id"): str,
        probatio.Required("x"): probatio.Coerce(float),
        probatio.Required("y"): probatio.Coerce(float),
        probatio.Required("width"): probatio.Coerce(float),
        probatio.Optional("rotation", default=0): probatio.In(MOUNTINGS),
    }
)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/create",
        probatio.Required("name"): probatio.All(str, probatio.Length(min=1, max=PLACE_NAME_MAX)),
        probatio.Required("background_id"): str,
        # the first frames of the wall, stored with it or not at all
        probatio.Optional("placements"): [_PLACEMENT],
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_create(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Create a place, with its placements when it comes with them."""
    rt = _rt(hass)
    for item in msg.get("placements", []):
        _require_frame(rt, item["device_id"])
    place = await rt.places.create(msg["name"], msg["background_id"])
    if "placements" in msg:
        try:
            place = await rt.places.set_placements(
                place.id, [Placement.from_dict(p) for p in msg["placements"]]
            )
        except Exception:
            # no empty wall is left behind that the panel would take for a finished one
            await rt.places.delete(place.id)
            raise
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/update",
        probatio.Required("place_id"): str,
        probatio.Optional("name"): probatio.All(str, probatio.Length(min=1, max=PLACE_NAME_MAX)),
        probatio.Optional("background_id"): str,
        probatio.Optional("order"): int,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_update(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Rename a place, change its background or order."""
    rt = _rt(hass)
    await rt.places.update(msg["place_id"], **_fields(msg, "place_id"))
    if "background_id" in msg:
        # a shipped photo brings its own width: the frames are redrawn on it
        await rt.places.refit(rt.frames.values())
    place = next(p for p in await rt.places.list() if p.id == msg["place_id"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/place/delete", probatio.Required("place_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_delete(hass: HomeAssistant, connection: Connection, msg: dict[str, Any]) -> None:
    """Delete a place together with the schedules and sleep plans aimed at it."""
    rt = _rt(hass)
    await rt.places.delete(msg["place_id"])
    gone = await drop_place_targets(rt, msg["place_id"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], gone)


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/place/reorder", probatio.Required("place_ids"): [str]}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_reorder(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Put the places in the order of the list, all or none."""
    places = await _rt(hass).places.reorder(msg["place_ids"])
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], {"places": [p.to_dict() for p in places]})


_FRACTION = probatio.All(probatio.Coerce(float), probatio.Range(min=0, max=1))
_BOX = probatio.Schema(
    {
        probatio.Required("x"): _FRACTION,
        probatio.Required("y"): _FRACTION,
        probatio.Required("w"): _FRACTION,
        probatio.Required("h"): _FRACTION,
    }
)
_MEASURE = probatio.Schema(
    {
        probatio.Required("x1"): _FRACTION,
        probatio.Required("y1"): _FRACTION,
        probatio.Required("x2"): _FRACTION,
        probatio.Required("y2"): _FRACTION,
        probatio.Required("mm"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=1, max=100_000)
        ),
    }
)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/background/update",
        probatio.Required("background_id"): str,
        probatio.Optional("name"): probatio.All(
            str, probatio.Length(min=1, max=BACKGROUND_NAME_MAX)
        ),
        probatio.Optional("crop"): _BOX,
        probatio.Optional("measure"): probatio.Any(None, _MEASURE),
        probatio.Optional("free_area"): probatio.Any(None, _BOX),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_background_update(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Rename an own wall photo, crop it, measure it or mark its free wall."""
    rt = _rt(hass)
    await rt.places.update_background(msg["background_id"], **_fields(msg, "background_id"))
    # a new scale or free wall moves the frames of the places on it
    await rt.places.refit(rt.frames.values())
    async_notify_changed(hass, "backgrounds")
    async_notify_changed(hass, "places")
    sign = _sign(hass, connection)
    entry = next(b for b in wire.background_entries(rt, sign) if b["id"] == msg["background_id"])
    connection.send_result(msg["id"], {"background": entry})


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/background/delete",
        probatio.Required("background_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_background_delete(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Delete an own wall photo; the places on it move to the default shipped photo."""
    rt = _rt(hass)
    moved = await rt.places.delete_background(msg["background_id"])
    await rt.places.refit(rt.frames.values())
    async_notify_changed(hass, "backgrounds")
    async_notify_changed(hass, "places")
    connection.send_result(
        msg["id"], {"moved": moved, "places": [p.to_dict() for p in await rt.places.list()]}
    )


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/place/placements",
        probatio.Required("place_id"): str,
        probatio.Required("placements"): [_PLACEMENT],
        # one metre of frame on a ten metre photo at most: a bound, not a measurement
        probatio.Optional("wall_width_mm"): probatio.All(
            probatio.Coerce(float), probatio.Range(min=100, max=100000)
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_place_placements(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Replace the frame placements of a place."""
    rt = _rt(hass)
    for item in msg["placements"]:
        _require_frame(rt, item["device_id"])
    ids = {item["device_id"] for item in msg["placements"]}
    places = await rt.places.list()
    if any(p.id == msg["place_id"] and p.default_name for p in places) and ids != set(rt.frames):
        # The overview always shows every frame, none leaves or joins by hand
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="overview_holds_all"
        )
    place = await rt.places.set_placements(
        msg["place_id"],
        [Placement.from_dict(p) for p in msg["placements"]],
        msg.get("wall_width_mm"),
    )
    async_notify_changed(hass, "places")
    connection.send_result(msg["id"], place.to_dict())
