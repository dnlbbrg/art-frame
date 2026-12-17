"""Zip download of an album."""

from __future__ import annotations

import re
from urllib.parse import quote
import zipfile

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView, require_admin

from .const import DOMAIN
from .http_support import BASE, _extension, _runtime, sniff_mime
from .library_errors import LibraryError


class _ZipSink:
    """Write-only buffer that lets zipfile stream into a response."""

    def __init__(self) -> None:
        self._chunks: list[bytes] = []
        self._pos = 0

    def write(self, data: bytes) -> int:
        self._chunks.append(bytes(data))
        self._pos += len(data)
        return len(data)

    def tell(self) -> int:
        return self._pos

    def flush(self) -> None:
        """Nothing to flush, the caller drains the buffer."""

    def drain(self) -> bytes:
        data = b"".join(self._chunks)
        self._chunks.clear()
        return data


class AlbumZipView(HomeAssistantView):
    """Download an album as a zip of the original files."""

    url = f"{BASE}/album/{{album_id}}.zip"
    name = f"api:{DOMAIN}:album_zip"

    @require_admin
    async def get(self, request: web.Request, album_id: str) -> web.StreamResponse:
        """Stream the zip, one image at a time."""
        hass = request.app[KEY_HASS]
        rt = _runtime(request)
        album = next((a for a in await rt.library.albums() if a.id == album_id), None)
        if album is None:
            raise web.HTTPNotFound(text="Unknown album")
        # The album as the panel shows it: a picture in the trash is not handed out.
        album = rt.library.live_album(album)
        name = re.sub(r"[^\w.-]+", "_", album.name) or "album"
        # Headers are Latin-1: an ASCII fallback for old clients, the real name as RFC 6266
        # filename* (an album "Küche" downloads as Küche.zip, not mangled).
        fallback = re.sub(r"[^A-Za-z0-9.-]+", "_", name)
        response = web.StreamResponse(
            headers={
                # A shared cache that keys on ".zip" must not keep the private originals.
                "Cache-Control": "private, no-store",
                "Content-Disposition": f'attachment; filename="{fallback}.zip"; '
                f"filename*=UTF-8''{quote(name + '.zip')}",
            }
        )
        response.content_type = "application/zip"
        await response.prepare(request)
        sink = _ZipSink()
        # Images are already compressed, so members are stored.
        with zipfile.ZipFile(sink, "w", zipfile.ZIP_STORED) as archive:  # type: ignore[call-overload]
            for number, image_id in enumerate(album.image_ids, 1):
                try:
                    image = await rt.library.get(image_id)
                    data = await rt.library.original_bytes(image_id)
                except LibraryError:
                    continue
                title = re.sub(r"[^\w.-]+", "_", image.title or image.id)[:60]
                member = f"{number:03d}-{title}.{_extension(sniff_mime(data))}"
                await hass.async_add_executor_job(archive.writestr, member, data)
                await response.write(sink.drain())
        await response.write(sink.drain())
        await response.write_eof()
        return response
