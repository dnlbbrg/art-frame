"""Helpers shared by the websocket command modules."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError

from . import wire
from .const import DOMAIN
from .models import FrameInfo
from .runtime import ArtFrameRuntime, async_get_runtime

type Connection = websocket_api.ActiveConnection
_Handler = Callable[[HomeAssistant, Connection, dict[str, Any]], Any]


def _rt(hass: HomeAssistant) -> ArtFrameRuntime:
    return async_get_runtime(hass)


def _sign(hass: HomeAssistant, connection: Connection) -> wire.Signer:
    return wire.signer(hass, connection.refresh_token_id)


def _is_admin(connection: Connection) -> bool:
    return bool(connection.user and connection.user.is_admin)


def _fields(msg: dict[str, Any], *keys: str) -> dict[str, Any]:
    """Return the optional payload fields, without the message envelope and the keys."""
    return {k: v for k, v in msg.items() if k not in ("id", "type", *keys)}


def _require_frame(rt: ArtFrameRuntime, device_id: str) -> FrameInfo:
    try:
        return rt.frames[device_id]
    except KeyError:
        raise ServiceValidationError(
            translation_domain=DOMAIN, translation_key="unknown_frame"
        ) from None


async def _require_place(rt: ArtFrameRuntime, place_id: str) -> None:
    if all(p.id != place_id for p in await rt.places.list()):
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="place_not_found")


def _entry_of(hass: HomeAssistant, rt: ArtFrameRuntime) -> ConfigEntry:
    """Return the loaded config entry that owns ``rt``."""
    return next(
        e
        for e in hass.config_entries.async_loaded_entries(DOMAIN)
        if getattr(e, "runtime_data", None) is rt
    )
