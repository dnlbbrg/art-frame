"""Fetch image bytes from a media source item or a web URL."""

from __future__ import annotations

import asyncio
import ipaddress
import math
from pathlib import Path
import socket
from urllib.parse import urljoin, urlsplit

import aiohttp
from homeassistant.components import media_source
from homeassistant.components.media_player import async_process_play_media_url
from homeassistant.components.media_source import PlayMedia
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .const import DOMAIN, MAX_UPLOAD_BYTES
from .imaging import InvalidImageError
from .library_errors import DiskFullError

MAX_REDIRECTS = 3
DOWNLOAD_TIMEOUT = aiohttp.ClientTimeout(total=60)
CHUNK = 65536


def _error(key: str) -> ServiceValidationError:
    return ServiceValidationError(translation_domain=DOMAIN, translation_key=key)


def too_large_error(size: int | None) -> ServiceValidationError:
    """Name the size (whole MB, rounded up) when it is known; a stopped stream does not know it."""
    if size is None:
        return _error("image_too_large_unknown")
    return ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key="image_too_large",
        translation_placeholders={"size": str(math.ceil(size / 1_000_000))},
    )


def intake_error(err: Exception) -> ServiceValidationError | None:
    """Translate a size, pixel or disk refusal from fit_intake or Library.add; None for the rest.

    Callers check this before their generic (InvalidImageError, LibraryError) handling, since
    DiskFullError is a LibraryError and must not read as "not a valid image".
    """
    if isinstance(err, DiskFullError):
        return _error("disk_full")
    if isinstance(err, InvalidImageError) and err.code == "too_many_pixels":
        mp = err.details.get("megapixels")
        if mp is None:
            return _error("image_too_many_pixels_unknown")
        return ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="image_too_many_pixels",
            translation_placeholders={"mp": str(mp)},
        )
    if isinstance(err, InvalidImageError) and err.code == "too_large":
        return too_large_error(int(err.details["size_bytes"]))
    return None


def _content_length(value: str | None) -> int:
    """Return the announced length; a value that is not a number counts as absent."""
    try:
        return int(value or 0)
    except ValueError:
        return 0


def _read_file(path: Path) -> bytes:
    if (size := path.stat().st_size) > MAX_UPLOAD_BYTES:
        raise too_large_error(size)
    return path.read_bytes()


async def _resolve(host: str) -> list[str]:
    """Return the addresses a host name points to."""
    loop = asyncio.get_running_loop()
    try:
        infos = await loop.getaddrinfo(host, None, type=socket.SOCK_STREAM)
    except UnicodeError as err:
        # An empty or over-long label in the host name cannot be encoded for the lookup.
        raise _error("invalid_url") from err
    except OSError as err:
        raise _error("download_failed") from err
    return [str(info[4][0]) for info in infos]


async def _check_public_url(url: str) -> None:
    """Allow only http(s) URLs whose host resolves to public addresses.

    shortcut: the name is resolved here and again by aiohttp, so a DNS rebinding
    attacker could slip through, upgrade by pinning the checked address in a
    custom connector if URL import is ever exposed to untrusted users.
    """
    try:
        parts = urlsplit(url)
        host = parts.hostname
    except ValueError as err:
        raise _error("invalid_url") from err
    if parts.scheme not in ("http", "https") or not host:
        raise _error("invalid_url")
    try:
        addresses = [str(ipaddress.ip_address(host))]
    except ValueError:
        addresses = await _resolve(host)
    for address in addresses:
        if not ipaddress.ip_address(address.split("%")[0]).is_global:
            raise _error("invalid_url")


async def _download(session: aiohttp.ClientSession, url: str, *, public_only: bool) -> bytes:
    """GET a URL, following a few redirects, capped at the upload limit."""
    for _ in range(MAX_REDIRECTS + 1):
        if public_only:
            await _check_public_url(url)
        try:
            async with session.get(url, allow_redirects=False, timeout=DOWNLOAD_TIMEOUT) as resp:
                if resp.status in (301, 302, 303, 307, 308) and resp.headers.get("Location"):
                    try:
                        url = urljoin(url, resp.headers["Location"])
                    except ValueError as err:
                        raise _error("download_failed") from err
                    continue
                if resp.status != 200:
                    raise _error("download_failed")
                announced = _content_length(resp.headers.get("Content-Length"))
                if announced > MAX_UPLOAD_BYTES:
                    raise too_large_error(announced)
                data = bytearray()
                async for chunk in resp.content.iter_chunked(CHUNK):
                    data += chunk
                    if len(data) > MAX_UPLOAD_BYTES:
                        raise too_large_error(None)
                return bytes(data)
        except (aiohttp.ClientError, TimeoutError) as err:
            raise _error("download_failed") from err
    raise _error("download_failed")


async def async_read_local_file(hass: HomeAssistant, path: Path) -> bytes:
    """Read a local media file off the loop; a missing or unreadable file is a readable refusal."""
    try:
        return await hass.async_add_executor_job(_read_file, path)
    except OSError as err:
        raise _error("file_unreadable") from err


async def async_media_still(hass: HomeAssistant, media_content_id: str) -> bytes | None:
    """Return one picture from a source that can give one (camera, image entity), else None.

    Such items resolve to a stream that never ends, so the caller must not download them.
    """
    try:
        still = await media_source.async_get_media_image(hass, media_content_id)
    except (media_source.Unresolvable, HomeAssistantError) as err:
        raise _error("media_unresolvable") from err
    if still is None:
        return None
    if not still.mime_type.startswith("image/"):
        raise _error("not_an_image")
    if len(still.content) > MAX_UPLOAD_BYTES:
        raise too_large_error(len(still.content))
    return still.content


async def async_resolve_image(hass: HomeAssistant, media_content_id: str) -> PlayMedia:
    """Resolve a media source id and refuse what is not an image."""
    try:
        media = await media_source.async_resolve_media(hass, media_content_id, None)
    except (media_source.Unresolvable, HomeAssistantError, AssertionError) as err:
        # AssertionError: the local source asserts a known file type for a name without one.
        raise _error("media_unresolvable") from err
    if not (media.mime_type or "").startswith("image/"):
        raise _error("not_an_image")
    return media


async def async_fetch_image(
    hass: HomeAssistant, *, media_content_id: str | None = None, url: str | None = None
) -> bytes:
    """Return the bytes behind a media source id or a URL; the caller validates the image."""
    if (media_content_id is None) == (url is None):
        raise _error("no_image_source")
    session = async_get_clientsession(hass)
    if url is not None:
        return await _download(session, url, public_only=True)
    assert media_content_id is not None
    if (still := await async_media_still(hass, media_content_id)) is not None:
        return still
    media = await async_resolve_image(hass, media_content_id)
    if media.path is not None:
        return await async_read_local_file(hass, media.path)
    # The media source vouches for its own URL, so private addresses are fine here.
    return await _download(
        session, async_process_play_media_url(hass, media.url), public_only=False
    )
