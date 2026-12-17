"""Helpers shared by the panel HTTP views."""

from __future__ import annotations

import re
from urllib.parse import unquote

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.exceptions import ServiceValidationError

from .const import DOMAIN
from .imaging import InvalidImageError
from .library_errors import DiskFullError
from .models import ImageCredit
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
    if data.startswith(b"BM"):
        return "image/bmp"
    return "application/octet-stream"


def _extension(mime: str) -> str:
    return {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/bmp": "bmp",
    }.get(mime, "bin")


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


# An Unsplash download: <author>-<11 character photo id>-unsplash.<ext> (the id may hold "-", "_").
_UNSPLASH_NAME = re.compile(r"^(?P<author>.+?)-(?P<id>[\w-]{11})-unsplash$", re.IGNORECASE)


def unsplash_credit(filename: str) -> ImageCredit | None:
    """Return the credit an Unsplash download name carries, None for any other name."""
    match = _UNSPLASH_NAME.match(unquote(filename).rsplit(".", 1)[0])
    if not match:
        return None
    page = f"https://unsplash.com/photos/{match['id']}"
    return ImageCredit(
        name=match["author"].replace("-", " ").title(), url=page, site="Unsplash", source_url=page
    )


# Intake codes a background upload answers with; everything else is "unreadable".
_BACKGROUND_CODES = ("too_large", "too_many_pixels")


async def _store_background(
    rt: ArtFrameRuntime, payload: bytes, title: str, replace_id: str
) -> str | web.Response:
    """Store an upload as a new own background or under `replace_id`: its id or the error answer."""
    try:
        if not replace_id:
            return await rt.places.add_background(payload, title)
        await rt.places.replace_background(replace_id, payload)
    except DiskFullError:
        return _error("disk_full", 507)
    except ServiceValidationError as err:
        cause = err.__cause__
        if isinstance(cause, InvalidImageError) and cause.code in _BACKGROUND_CODES:
            return _error(cause.code, 415, **cause.details)
        return _error("unreadable", 415)
    return replace_id
