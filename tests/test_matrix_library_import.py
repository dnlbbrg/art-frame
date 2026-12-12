"""Combination matrix for URL and media-source import (matrices C and D).

Fake resolver (the hass loop's getaddrinfo) and the aiohttp mocker only; no real network.
Expected keys come from the oracles below, written independently.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
import ipaddress
from pathlib import Path
import socket
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.components.media_source import PlayMedia
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.const import MAX_UPLOAD_BYTES
from custom_components.artframe_studio.imaging import InvalidImageError, fit_intake
from custom_components.artframe_studio.importing import async_fetch_image
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.media_source import async_import_media
from tests.allpairs import covering, missing
from tests.panel_support import png

PUBLIC = "93.184.216.34"
CDN = "93.184.216.35"
SCHEMES = ["http", "https", "ftp", "file", "", "javascript"]
HOSTS = [
    PUBLIC,
    "10.0.0.1",
    "127.0.0.1",
    "::1",
    "169.254.1.1",
    "0.0.0.0",
    "::ffff:127.0.0.1",
    "mixed.example",
    "nowhere.invalid",
]
# Names the fake resolver knows; anything else is unresolvable.
DNS = {
    "mixed.example": [PUBLIC, "10.0.0.1"],
    "cdn1.example": [CDN],
    "cdn2.example": [CDN],
    "cdn3.example": [CDN],
    "cdn4.example": [CDN],
}
REDIRECTS = ["none", "3_public", "4_public", "1_private"]
SIZES = ["small_image", "content_length_over", "streamed_over", "exact_non_image"]
IMAGE = png()


def _url(scheme: str, host: str, path: str = "/img.png") -> str:
    netloc = f"[{host}]" if ":" in host else host
    return f"{scheme}://{netloc}{path}" if scheme else f"//{netloc}{path}"


def _private(address: str) -> bool:
    return not ipaddress.ip_address(address).is_global


def url_oracle(scheme: str, host: str, redirects: str, size: str) -> str:
    """Expected outcome key, ."""
    if scheme not in ("http", "https"):
        return "invalid_url"
    if host in DNS:
        if any(_private(a) for a in DNS[host]):
            return "invalid_url"
    elif host == "nowhere.invalid":
        return "download_failed"
    elif _private(host):
        return "invalid_url"
    if redirects == "1_private":
        return "invalid_url"
    if redirects == "4_public":
        return "download_failed"
    if size == "content_length_over":
        return "image_too_large"
    if size == "streamed_over":
        # The stream stops at the cap, so the message cannot name the size (M8u).
        return "image_too_large_unknown"
    if size == "exact_non_image":
        return "invalid_image"
    return "ok"


@contextmanager
def fake_dns(hass: HomeAssistant) -> Iterator[list[str]]:
    """Resolve names from DNS on the hass loop; record every lookup."""
    lookups: list[str] = []

    async def getaddrinfo(host: str, *_: Any, **__: Any) -> list[Any]:
        lookups.append(host)
        if host not in DNS:
            raise socket.gaierror(socket.EAI_NONAME, "unknown")
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (a, 0)) for a in DNS[host]]

    with patch.object(hass.loop, "getaddrinfo", getaddrinfo):
        yield lookups


def _register(mock: AiohttpClientMocker, url: str, redirects: str, size: str) -> None:
    hops = {"none": 0, "3_public": 3, "4_public": 4, "1_private": 1}[redirects]
    current = url
    for n in range(1, hops + 1):
        target = (
            "http://10.0.0.2/x.png" if redirects == "1_private" else f"https://cdn{n}.example/x.png"
        )
        mock.get(current, status=302, headers={"Location": target})
        current = target
    if size == "small_image":
        mock.get(current, content=IMAGE)
    elif size == "content_length_over":
        mock.get(current, content=IMAGE, headers={"Content-Length": str(MAX_UPLOAD_BYTES + 1)})
    elif size == "streamed_over":
        mock.get(current, content=b"\0" * (MAX_UPLOAD_BYTES + 1))
    else:
        mock.get(current, content=b"\0" * MAX_UPLOAD_BYTES)


async def _url_outcome(hass: HomeAssistant, url: str) -> str:
    """Fetch like the import service does, then validate like services._store."""
    try:
        data = await async_fetch_image(hass, url=url)
    except ServiceValidationError as err:
        return str(err.translation_key)
    try:
        await hass.async_add_executor_job(fit_intake, data)
    except InvalidImageError:
        return "invalid_image"
    return "ok"


FULL = [(s, h) for s in SCHEMES for h in HOSTS]
assert len(FULL) == 54
C_FACTORS: dict[str, list[Any]] = {
    "scheme": SCHEMES,
    "host": HOSTS,
    "redirects": REDIRECTS,
    "size": SIZES,
}
C_ROWS = covering(C_FACTORS)


async def test_url_scheme_host_full_product(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """Every scheme x host (54), no redirect, small image."""
    mismatches: list[Any] = []
    with fake_dns(hass):
        for scheme, host in FULL:
            aioclient_mock.clear_requests()
            url = _url(scheme, host)
            _register(aioclient_mock, url, "none", "small_image")
            want = url_oracle(scheme, host, "none", "small_image")
            got = await _url_outcome(hass, url)
            if got != want:
                mismatches.append(((scheme, host), want, got))
            if want == "invalid_url" and aioclient_mock.call_count:
                mismatches.append(((scheme, host), "no request", aioclient_mock.call_count))
    assert mismatches == []


async def test_url_pairwise_with_redirects_and_size(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """Pairwise over scheme, host, redirects and size."""
    assert missing(C_FACTORS, C_ROWS) == []
    assert len(C_ROWS) == 54
    mismatches: list[Any] = []
    with fake_dns(hass):
        for row in C_ROWS:
            aioclient_mock.clear_requests()
            url = _url(row["scheme"], row["host"])
            _register(aioclient_mock, url, row["redirects"], row["size"])
            want = url_oracle(**row)
            got = await _url_outcome(hass, url)
            if got != want:
                mismatches.append((row, want, got))
    assert mismatches == []


@pytest.mark.parametrize("scheme", ["http", "https"])
async def test_url_redirects_x_size_on_public_host(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker, scheme: str
) -> None:
    """Pairwise rows can hide redirects and size behind a refused scheme; this is the full
    redirects x size product (16) on a URL that passes the scheme and host checks."""
    rows = [(r, s) for r in REDIRECTS for s in SIZES]
    assert len(rows) == 16
    mismatches: list[Any] = []
    with fake_dns(hass) as lookups:
        for redirects, size in rows:
            aioclient_mock.clear_requests()
            url = _url(scheme, PUBLIC)
            _register(aioclient_mock, url, redirects, size)
            want = url_oracle(scheme, PUBLIC, redirects, size)
            got = await _url_outcome(hass, url)
            if got != want:
                mismatches.append(((redirects, size), want, got))
    assert mismatches == []
    # Every followed hop was checked against the resolver; the 4th redirect is never fetched.
    assert {"cdn1.example", "cdn2.example", "cdn3.example"} <= set(lookups)
    assert "cdn4.example" not in lookups


# -------------------------------------------- media-source URLs


@pytest.mark.xfail(
    strict=True, reason="a media source URL may point the import at a private address"
)
async def test_fetch_media_source_private_url_refused(
    hass: HomeAssistant, aioclient_mock: AiohttpClientMocker
) -> None:
    """'no redirects to private ranges': the service path follows a media URL anywhere."""
    aioclient_mock.get("http://10.0.0.1/a.png", content=IMAGE)
    with (
        patch(
            "custom_components.artframe_studio.importing.media_source.async_resolve_media",
            new=AsyncMock(return_value=PlayMedia("http://10.0.0.1/a.png", "image/png")),
        ),
        pytest.raises(ServiceValidationError),
    ):
        await async_fetch_image(hass, media_content_id="media-source://x/a")
    assert aioclient_mock.call_count == 0


@pytest.mark.xfail(
    strict=True, reason="a media source URL may point the import at a private address"
)
async def test_import_media_private_url_refused(
    hass: HomeAssistant, tmp_path: Path, aioclient_mock: AiohttpClientMocker
) -> None:
    """Same question on the panel path (media_source.async_import_media)."""
    lib = Library(hass, tmp_path / "lib")
    await lib.load()
    aioclient_mock.get("http://10.0.0.1/a.png", content=IMAGE)
    with (
        patch(
            "custom_components.artframe_studio.media_source.async_resolve_media",
            new=AsyncMock(return_value=PlayMedia("http://10.0.0.1/a.png", "image/png")),
        ),
        pytest.raises(ServiceValidationError),
    ):
        await async_import_media(hass, lib, "media-source://x/a")
    assert aioclient_mock.call_count == 0


# ------------------------------------------- matrix D: media-source import

MIMES = ["image/jpeg", "image/png", "text/plain", None]
LOCATIONS = ["media_dir", "outside", "http", "ftp"]
ALBUMS = ["none", "existing", "unknown"]


def media_oracle(mime: str | None, location: str, albums: str) -> str:
    """Expected: 'ok' or 'error'; errors come before any download (matrix D)."""
    if mime is None or not mime.startswith("image/"):
        return "error"
    if location in ("outside", "ftp") or albums == "unknown":
        return "error"
    return "ok"


def _gap(mime: str | None, location: str, albums: str) -> str | None:
    if mime is None:
        return "media without a MIME type crashes with AttributeError"
    if not mime.startswith("image/"):
        return None
    if location == "outside" and albums != "unknown":
        return "a local media path outside the media dirs is read and imported"
    if location == "http" and albums == "unknown":
        return "an unknown album is refused only after the download"
    return None


def _d_params() -> list[Any]:
    params = []
    for mime in MIMES:
        for location in LOCATIONS:
            for albums in ALBUMS:
                reason = _gap(mime, location, albums)
                marks = [pytest.mark.xfail(strict=True, reason=reason)] if reason else []
                params.append(
                    pytest.param(
                        mime, location, albums, marks=marks, id=f"{mime}-{location}-{albums}"
                    )
                )
    return params


D_PARAMS = _d_params()
assert len(D_PARAMS) == 48


@pytest.mark.parametrize(("mime", "location", "albums"), D_PARAMS)
async def test_import_media_matrix(
    hass: HomeAssistant,
    tmp_path: Path,
    aioclient_mock: AiohttpClientMocker,
    mime: str | None,
    location: str,
    albums: str,
) -> None:
    """Media import: mime x location x album; errors are ServiceValidationError, never a crash."""
    media_dir = tmp_path / "media"
    media_dir.mkdir()
    hass.config.media_dirs = {"local": str(media_dir)}
    outside = tmp_path / "outside"
    outside.mkdir()
    (media_dir / "a.png").write_bytes(IMAGE)
    (outside / "secret.png").write_bytes(IMAGE)
    lib = Library(hass, tmp_path / "lib")
    await lib.load()
    album = await lib.create_album("A")
    album_arg = {"none": None, "existing": [album.id], "unknown": ["no-such-album"]}[albums]
    # A media source that breaks the PlayMedia contract may hand over None as the MIME type.
    media_mime: Any = mime
    play = {
        "media_dir": PlayMedia("/media/local/a.png", media_mime, path=media_dir / "a.png"),
        "outside": PlayMedia("/media/local/x.png", media_mime, path=outside / "secret.png"),
        "http": PlayMedia("http://cam.example/a.png", media_mime),
        "ftp": PlayMedia("ftp://cam.example/a.png", media_mime),
    }[location]
    aioclient_mock.get("http://cam.example/a.png", content=IMAGE)
    want = media_oracle(mime, location, albums)
    with patch(
        "custom_components.artframe_studio.media_source.async_resolve_media",
        new=AsyncMock(return_value=play),
    ):
        if want == "error":
            with pytest.raises(ServiceValidationError):
                await async_import_media(hass, lib, "media-source://x/a", albums=album_arg)
            assert aioclient_mock.call_count == 0
            assert (await lib.list(None))[0] == []
            return
        image, _ = await async_import_media(hass, lib, "media-source://x/a", albums=album_arg)
    assert image.source == "media_source"
    assert image.albums == (album_arg or [])
