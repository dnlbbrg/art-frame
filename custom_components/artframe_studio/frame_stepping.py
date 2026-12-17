"""What the scheduler asks of a frame beyond a delivery: its own next command and its album size."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any

from homeassistant.core import HomeAssistant

from .api.openapi import OpenApiClient
from .runtime import async_notify_changed


def known_album_count(coordinators: dict[str, Any], device_id: str) -> int | None:
    """Return how many pictures the frame's own album holds, None while that is unknown."""
    coordinator = coordinators.get(device_id)
    album = coordinator.album if coordinator is not None else None
    return len(album) if album is not None else None


def frame_stepper(
    hass: HomeAssistant, openapi: OpenApiClient, coordinators: dict[str, Any]
) -> Callable[[str], Awaitable[None]]:
    """Return the scheduler's step: the frame's own next command, then the normal status poll."""

    async def step(device_id: str) -> None:
        await openapi.next(device_id)
        await coordinators[device_id].poll()
        async_notify_changed(hass, "frames", {"device_id": device_id})

    return step
