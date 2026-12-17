"""Websocket commands for the Bildstudio recipe of an image."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
import probatio

from .const import DOMAIN
from .imaging_recipe import ASPECTS, TONE_KEYS
from .library_errors import EditConflictError
from .runtime import async_notify_library
from .websocket_common import Connection, _rt

# Recipe v2 of the Bildstudio: typed, range checked, no unknown keys.
_TONE = probatio.All(probatio.Coerce(int), probatio.Range(min=-100, max=100))
_UNIT = probatio.All(probatio.Coerce(float), probatio.Range(min=0, max=1))
# The crop centre and focal point live in the keystone corrected space, which reaches past the
# photo (its corners lie between -0.41 and 1.41 at full perspective), so they are not unit values.
_CENTRE = probatio.All(probatio.Coerce(float), probatio.Range(min=-1, max=2))
RECIPE_SCHEMA = probatio.Schema(
    {
        probatio.Optional("v"): 2,
        probatio.Optional("rev"): int,
        probatio.Optional("updated"): str,
        probatio.Optional("updated_by"): str,
        probatio.Required("geometry"): {
            probatio.Required("rot90"): probatio.In([0, 1, 2, 3]),
            probatio.Required("flip_h"): bool,
            probatio.Required("flip_v"): bool,
            probatio.Required("straighten"): probatio.All(
                probatio.Coerce(float), probatio.Range(min=-45, max=45)
            ),
            probatio.Required("perspective"): {
                probatio.Required("v"): _TONE,
                probatio.Required("h"): _TONE,
            },
        },
        probatio.Required("tone"): {
            **{probatio.Required(k): _TONE for k in TONE_KEYS if k != "sharpness"},
            probatio.Required("sharpness"): probatio.All(
                probatio.Coerce(int), probatio.Range(min=0, max=100)
            ),
            probatio.Required("helper"): probatio.Any(
                None,
                {
                    probatio.Required("kind"): probatio.In(["balance", "punch"]),
                    probatio.Required("amount"): probatio.All(
                        probatio.Coerce(int), probatio.Range(min=0, max=100)
                    ),
                    probatio.Required("black"): _UNIT,
                    probatio.Required("white"): _UNIT,
                    probatio.Required("gamma"): probatio.All(
                        probatio.Coerce(float), probatio.Range(min=0.2, max=5)
                    ),
                },
            ),
        },
        probatio.Required("focal_o"): probatio.All([_CENTRE], probatio.Length(min=2, max=2)),
        probatio.Required("crops"): {
            probatio.In(list(ASPECTS)): {
                probatio.Required("cx"): _CENTRE,
                probatio.Required("cy"): _CENTRE,
                probatio.Required("size"): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=0.001, max=1)
                ),
                probatio.Required("ar"): probatio.In(["frame", "original", "free"]),
                probatio.Optional("ratio"): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=0.2, max=5)
                ),
                probatio.Required("made_for"): probatio.In(["portrait", "landscape"]),
            }
        },
        probatio.Required("finish"): {
            probatio.Required("fit"): probatio.In(["cover", "contain"]),
            probatio.Optional("background"): probatio.In(
                ["blur", "white", "black", "red", "yellow", "blue", "green"]
            ),
            probatio.Required("mat"): probatio.Any(
                None,
                {
                    probatio.Required("percent"): probatio.All(
                        probatio.Coerce(int), probatio.Range(min=0, max=20)
                    ),
                    probatio.Required("color"): probatio.In(
                        ["white", "black", "red", "yellow", "blue", "green"]
                    ),
                },
            ),
        },
    }
)


async def _edit_reply(hass: HomeAssistant, image: Any) -> dict[str, Any]:
    edit = image.edit or {}
    reply = {"recipe": image.edit, "rev": int(edit.get("rev", 0)), "updated_by_name": None}
    if edit.get("updated_by"):
        user = await hass.auth.async_get_user(edit["updated_by"])
        reply["updated_by_name"] = user.name if user else None
    return reply


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/get_edit", probatio.Required("image_id"): str}
)
@websocket_api.async_response
async def ws_library_get_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Return the image's Bildstudio recipe (None when it was never edited) and its revision."""
    image = _rt(hass).library.image(msg["image_id"])
    connection.send_result(msg["id"], await _edit_reply(hass, image))


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/library/save_edit",
        probatio.Required("image_id"): str,
        probatio.Required("recipe"): RECIPE_SCHEMA,
        probatio.Optional("base_rev"): probatio.Any(int, None),
    }
)
@websocket_api.async_response
async def ws_library_save_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Store a recipe; ``edit_conflict`` when someone saved since ``base_rev``."""
    try:
        image = await _rt(hass).library.save_edit(
            msg["image_id"],
            msg["recipe"],
            msg.get("base_rev"),
            connection.user.id if connection.user else None,
        )
    except EditConflictError as err:
        connection.send_error(msg["id"], "edit_conflict", str(err))
        return
    async_notify_library(hass, "upsert", [image.id])
    connection.send_result(msg["id"], await _edit_reply(hass, image))


@websocket_api.websocket_command(
    {probatio.Required("type"): f"{DOMAIN}/library/clear_edit", probatio.Required("image_id"): str}
)
@websocket_api.async_response
async def ws_library_clear_edit(
    hass: HomeAssistant, connection: Connection, msg: dict[str, Any]
) -> None:
    """Remove the recipe: the image is sent as the original again."""
    image = await _rt(hass).library.clear_edit(msg["image_id"])
    async_notify_library(hass, "upsert", [image.id])
    connection.send_result(msg["id"], await _edit_reply(hass, image))
