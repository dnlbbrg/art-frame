"""Helpers shared by the panel HTTP views."""

from __future__ import annotations

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.exceptions import ServiceValidationError

from .const import DOMAIN
from .runtime import ArtFrameRuntime, async_get_runtime

BASE = f"/api/{DOMAIN}"
CACHE_HEADERS = {"Cache-Control": "private, max-age=3600"}


def sniff_mime(data: bytes) -> str:
    """Return the image MIME type from magic bytes."""
    if data.startswith(b"\xff\xd8"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"GIF8"):
        return "image/gif"
    return "application/octet-stream"


def _extension(mime: str) -> str:
    return {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}.get(
        mime, "bin"
    )


def _image_response(data: bytes, mime: str | None = None) -> web.Response:
    return web.Response(body=data, content_type=mime or sniff_mime(data), headers=CACHE_HEADERS)


def _error(code: str, status: int, **details: int | str) -> web.Response:
    """Return a JSON error the panel can show (``code`` and ``message``, ``error`` for scripts)."""
    return HomeAssistantView.json(
        {"error": code, "code": code, "message": code, **details}, status_code=status
    )


def _runtime(request: web.Request) -> ArtFrameRuntime:
    try:
        return async_get_runtime(request.app[KEY_HASS])
    except ServiceValidationError as err:
        raise web.HTTPServiceUnavailable(text=str(err)) from err
