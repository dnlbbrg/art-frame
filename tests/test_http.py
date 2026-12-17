"""Tests for the panel HTTP views and panel registration."""

from __future__ import annotations

import asyncio
from dataclasses import replace
from datetime import timedelta
import io
from pathlib import Path
import re
from unittest.mock import AsyncMock, patch

from aiohttp import FormData
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from PIL import Image
import pytest

from custom_components.artframe_studio import http as http_mod
from custom_components.artframe_studio.const import MAX_UPLOAD_BYTES, PANEL_URL_PATH
from custom_components.artframe_studio.http import UploadView
from custom_components.artframe_studio.models import AlbumEntry
from custom_components.artframe_studio.panel import async_setup
from tests.panel_support import (
    FakeApp,
    FakeRuntime,
    form,
    panel_rt,  # noqa: F401
    png,
)

BASE = "/api/artframe_studio"


def test_upload_view_body_limit_is_40mb() -> None:
    assert MAX_UPLOAD_BYTES == 40_000_000
    assert 40_000_000 <= UploadView.max_body_size < 41_000_000


@pytest.mark.parametrize(
    ("filename", "photo"),
    [
        ("daniel-boberg--GBSSpolx7M-unsplash.jpg", "-GBSSpolx7M"),
        ("daniel-boberg-UHY-viL5svY-unsplash.jpg", "UHY-viL5svY"),
        ("daniel-boberg-AqrgSYH_PQY-unsplash.jpg", "AqrgSYH_PQY"),
    ],
)
async def test_upload_unsplash_name_has_no_title_but_a_credit(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, filename: str, photo: str
) -> None:
    client = await hass_client()
    reply = await client.post(f"{BASE}/upload", data=form(png((9, 9, 9)), filename))
    image = (await reply.json())["images"][0]
    assert image["title"] is None
    assert image["credit"]["name"] == "Daniel Boberg"
    assert image["credit"]["site"] == "Unsplash"
    assert image["credit"]["source_url"] == f"https://unsplash.com/photos/{photo}"


async def test_upload_other_names_keep_their_stem_and_have_no_credit(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    client = await hass_client()
    reply = await client.post(f"{BASE}/upload", data=form(png((8, 8, 8)), "sunset-unsplash.jpg"))
    image = (await reply.json())["images"][0]
    assert image["title"] == "sunset-unsplash"
    assert image.get("credit") is None


async def test_upload_limits_and_mime(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, hass_client_no_auth
) -> None:
    client = await hass_client()
    assert (await hass_client_no_auth()).post  # server shared
    anonymous = await hass_client_no_auth()
    assert (await anonymous.post(f"{BASE}/upload", data=form(png()))).status == 401

    ok = await client.post(f"{BASE}/upload", data=form(png(), "My Photo.png"))
    assert ok.status == 200
    body = await ok.json()
    assert body["images"][0]["title"] == "My Photo"
    assert body["images"][0]["width"] == 40

    # Same bytes again: deduplicated, same id.
    again = await (await client.post(f"{BASE}/upload", data=form(png()))).json()
    assert again["images"][0]["id"] == body["images"][0]["id"]

    # A text file declared as an image is rejected by decoding.
    bad = await client.post(f"{BASE}/upload", data=form(b"hello", "x.png"))
    assert bad.status == 415
    assert (await bad.json())["errors"][0]["error"] == "invalid_image"

    # No file part at all.
    empty = FormData()
    empty.add_field("note", "hi")
    assert (await client.post(f"{BASE}/upload", data=empty)).status == 400

    # Unknown album.
    assert (await client.post(f"{BASE}/upload?album=nope", data=form(png()))).status == 404

    # Too large: the per-file cap is enforced while streaming.
    with patch.object(http_mod, "MAX_UPLOAD_BYTES", 500):
        big = await client.post(f"{BASE}/upload", data=form(png(size=(300, 300))))
    assert big.status == 413
    images, _ = await rt.library.list(None)
    assert len(images) == 1


async def test_upload_is_admin_only(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, hass_read_only_access_token
) -> None:
    reader = await hass_client(hass_read_only_access_token)
    denied = await reader.post(f"{BASE}/upload", data=form(png()))
    assert denied.status in (401, 403)
    assert (await rt.library.list(None))[0] == []
    admin = await hass_client()
    assert (await admin.post(f"{BASE}/upload", data=form(png()))).status == 200


async def test_upload_into_album(hass: HomeAssistant, rt: FakeRuntime, hass_client) -> None:
    album = await rt.library.create_album("Trip")
    client = await hass_client()
    reply = await client.post(f"{BASE}/upload?album={album.id}", data=form(png()))
    assert reply.status == 200
    assert (await rt.library.albums())[0].image_ids == [(await reply.json())["images"][0]["id"]]


async def test_upload_album_id_form_field(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    """The panel sends album_id as a form field before the files (frontend/src/data/ws.ts)."""
    album = await rt.library.create_album("Trip")
    client = await hass_client()
    body = FormData()
    body.add_field("album_id", album.id)
    body.add_field("file", png(), filename="a.png", content_type="image/png")
    reply = await client.post(f"{BASE}/upload", data=body)
    assert reply.status == 200
    image_id = (await reply.json())["images"][0]["id"]
    assert (await rt.library.albums())[0].image_ids == [image_id]

    unknown = FormData()
    unknown.add_field("album_id", "nope")
    unknown.add_field("file", png(size=(41, 40)), filename="b.png", content_type="image/png")
    assert (await client.post(f"{BASE}/upload", data=unknown)).status == 404
    images, _ = await rt.library.list(None)
    assert [i.id for i in images] == [image_id]


async def test_image_requires_auth_or_signed_path(
    hass: HomeAssistant, rt: FakeRuntime, hass_client_no_auth, hass_client
) -> None:
    image = await rt.library.add(png(), title="a", source="test")
    anonymous = await hass_client_no_auth()
    for kind in ("original", "thumb", "variant", "proof"):
        path = f"{BASE}/image/{image.id}/{kind}"
        assert (await anonymous.get(path)).status == 401, kind
        signed = async_sign_path(hass, path, timedelta(minutes=1))
        reply = await anonymous.get(signed)
        assert reply.status == 200, kind
    assert (
        await (
            await anonymous.get(
                async_sign_path(hass, f"{BASE}/image/{image.id}/original", timedelta(minutes=1))
            )
        ).read()
    ) == png()
    thumb = await anonymous.get(
        async_sign_path(hass, f"{BASE}/image/{image.id}/thumb", timedelta(minutes=1))
    )
    assert thumb.content_type == "image/webp"

    client = await hass_client()
    proof = await client.get(f"{BASE}/image/{image.id}/proof?frame=F2&fit=contain")
    assert proof.content_type == "image/png"
    assert (await client.get(f"{BASE}/image/{image.id}/variant?frame=ghost")).status == 404
    assert (await client.get(f"{BASE}/image/{image.id}/variant?fit=zoom")).status == 400
    assert (await client.get(f"{BASE}/image/{image.id}/other")).status == 404
    assert (await client.get(f"{BASE}/image/missing/original")).status == 404


async def test_frame_current_serves_cached_bytes(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    client = await hass_client()
    assert (await client.get(f"{BASE}/frame/F1/current")).status == 404
    rt.coordinators["F1"].cached = png()
    reply = await client.get(f"{BASE}/frame/F1/current")
    assert reply.status == 200
    assert reply.content_type == "image/png"
    assert (await client.get(f"{BASE}/frame/ghost/current")).status == 404


async def test_frame_current_answers_a_matching_etag_with_304(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    rt.coordinators["F1"].cached = png()
    client = await hass_client()
    first = await client.get(f"{BASE}/frame/F1/current")
    assert first.status == 200
    etag = first.headers["ETag"]
    assert first.headers["Cache-Control"] == "private, max-age=3600"
    again = await client.get(f"{BASE}/frame/F1/current", headers={"If-None-Match": etag})
    assert again.status == 304
    assert await again.read() == b""
    weak = await client.get(f"{BASE}/frame/F1/current", headers={"If-None-Match": f"W/{etag}"})
    assert weak.status == 304
    # Another mounting is another picture: new tag, full reply.
    rt.frames["F1"] = replace(rt.frames["F1"], mounting=90)
    turned = await client.get(f"{BASE}/frame/F1/current", headers={"If-None-Match": etag})
    assert turned.status == 200
    assert turned.headers["ETag"] != etag
    # A new picture under the same key-less cache gets a new tag too.
    rt.coordinators["F1"].cached_key = "k2"
    fresh = await client.get(f"{BASE}/frame/F1/current", headers={"If-None-Match": etag})
    assert fresh.status == 200


async def test_frame_current_turns_each_picture_once(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    rt.coordinators["F1"].cached = png()
    rt.frames["F1"] = replace(rt.frames["F1"], mounting=90)
    client = await hass_client()
    with patch(
        "custom_components.artframe_studio.imaging.upright", side_effect=lambda b, m: b
    ) as turn:
        for _ in range(3):
            assert (await client.get(f"{BASE}/frame/F1/current")).status == 200
        assert turn.call_count == 1
        rt.coordinators["F1"].cached = png((1, 2, 3))
        assert (await client.get(f"{BASE}/frame/F1/current")).status == 200
        assert turn.call_count == 2


async def test_frame_current_turns_a_landscape_buffer_upright(
    hass: HomeAssistant, rt: FakeRuntime, hass_client
) -> None:
    # The buffer is portrait with the picture's top on its right edge (landscape upload turned
    # 90 degrees clockwise); red marks that top edge.
    buffer = Image.new("RGB", (30, 40), (255, 255, 255))
    buffer.paste((255, 0, 0), (25, 0, 30, 40))
    raw = io.BytesIO()
    buffer.save(raw, "PNG")
    rt.frames["F1"] = replace(rt.frames["F1"], mounting=270)
    rt.coordinators["F1"].cached = raw.getvalue()
    client = await hass_client()
    reply = await client.get(f"{BASE}/frame/F1/current")
    assert reply.status == 200
    shown = Image.open(io.BytesIO(await reply.read())).convert("RGB")
    assert shown.size == (40, 30)
    red, _, blue = shown.getpixel((20, 1))
    assert red > 200 and blue < 60


async def test_frame_album_thumb_proxy(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, aioclient_mock
) -> None:
    client = await hass_client()
    assert (await client.get(f"{BASE}/frame/F1/album/7/thumb")).status == 404
    rt.app = FakeApp(
        [
            AlbumEntry(
                1,
                7,
                0,
                True,
                "https://frames.s3.amazonaws.com/t.png?X-Amz-Signature=s",
                "https://m",
                None,
                None,
                True,
            )
        ]
    )
    aioclient_mock.get("https://frames.s3.amazonaws.com/t.png?X-Amz-Signature=s", content=png())
    reply = await client.get(f"{BASE}/frame/F1/album/7/thumb")
    assert reply.status == 200
    assert reply.content_type == "image/png"
    assert (await client.get(f"{BASE}/frame/F1/album/8/thumb")).status == 404
    await client.get(f"{BASE}/frame/F1/album/7/thumb")
    assert rt.app.calls == 1  # album listing is cached within the freshness window


async def test_frame_album_thumb_reads_as_it_hangs(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, aioclient_mock
) -> None:
    """The vendor keeps the thumb turned against the mounting; the proxy turns it back."""
    # A landscape scene as the frame stores it at mounting 90: portrait, its top on the left.
    stored = Image.new("RGB", (30, 40), "blue")
    stored.paste((255, 0, 0), (0, 0, 15, 40))
    buffer = io.BytesIO()
    stored.save(buffer, "PNG")
    url = "https://frames.s3.amazonaws.com/s.png?X-Amz-Signature=s"
    rt.app = FakeApp([AlbumEntry(1, 7, 0, True, url, "https://m", None, None, True)])
    aioclient_mock.get(url, content=buffer.getvalue())
    rt.frames["F1"] = replace(rt.frames["F1"], mounting=90)
    client = await hass_client()
    reply = await client.get(f"{BASE}/frame/F1/album/7/thumb")
    assert reply.status == 200
    shown = Image.open(io.BytesIO(await reply.read())).convert("RGB")
    assert shown.size == (40, 30)  # landscape again
    red, top, bottom = (255, 0, 0), shown.getpixel((20, 3)), shown.getpixel((20, 26))
    assert all(abs(a - b) < 40 for a, b in zip(top, red, strict=True))  # the top is back on top
    assert all(abs(a - b) < 40 for a, b in zip(bottom, (0, 0, 255), strict=True))


async def test_panel_registered_once_across_reloads(hass: HomeAssistant, hass_client) -> None:
    assert await async_setup_component(hass, "http", {})
    assert await async_setup_component(hass, "websocket_api", {})
    with (
        patch(
            "custom_components.artframe_studio.panel.panel_custom.async_register_panel",
            new_callable=AsyncMock,
        ) as register,
        patch("custom_components.artframe_studio.panel.frontend.add_extra_js_url") as extra_js,
    ):
        await async_setup(hass)
        await async_setup(hass)
        await async_setup(hass)
    assert register.call_count == 1
    kwargs = register.call_args.kwargs
    assert kwargs["frontend_url_path"] == PANEL_URL_PATH
    assert kwargs["webcomponent_name"] == "artframe-studio-panel"
    assert kwargs["require_admin"] is False
    assert kwargs["module_url"].startswith("/artframe_studio_static/artframe-studio.js?v=")
    # The sidebar shows the brand mark from the icon set the extra module registers.
    assert kwargs["sidebar_icon"] == "artframe:mark"
    assert extra_js.call_count == 1
    assert extra_js.call_args.args[1].startswith("/artframe_studio_static/artframe-icons.js?v=")
    client = await hass_client()
    icons = await client.get("/artframe_studio_static/artframe-icons.js")
    assert icons.status == 200
    # The entry may only import a shared chunk; the icon set is registered in one of them.
    entry = await icons.text()
    sources = [entry]
    for chunk in re.findall(r'from"\./(chunks/[^"]+\.js)"', entry):
        response = await client.get(f"/artframe_studio_static/{chunk}")
        assert response.status == 200
        sources.append(await response.text())
    assert any("customIcons" in source for source in sources)


async def test_static_paths_tolerate_missing_bundle(
    hass: HomeAssistant, hass_client, tmp_path: Path
) -> None:
    assert await async_setup_component(hass, "http", {})
    assert await async_setup_component(hass, "websocket_api", {})
    with (
        patch(
            "custom_components.artframe_studio.panel.panel_custom.async_register_panel",
            new_callable=AsyncMock,
        ),
        patch("custom_components.artframe_studio.panel.frontend.add_extra_js_url"),
        patch("custom_components.artframe_studio.panel.FRONTEND_DIR", tmp_path / "missing"),
    ):
        await async_setup(hass)
    client = await hass_client()
    assert (await client.get("/artframe_studio_static/artframe-studio.js")).status == 404
    shipped = await client.get("/artframe_studio_static/backgrounds/wand-akustik.jpg")
    assert shipped.status == 200


@pytest.mark.parametrize("known", [False, True])
async def test_upload_into_album_pushes_the_album(
    hass: HomeAssistant, rt: FakeRuntime, hass_client, hass_ws_client, known: bool
) -> None:
    """The album counter in the panel follows an upload, also of a picture the library holds."""
    album = await rt.library.create_album("Trip")
    if known:
        await rt.library.add(png(), title="Am See", source="upload")
    socket = await hass_ws_client(hass)
    await socket.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await socket.receive_json())["success"]
    client = await hass_client()
    reply = await client.post(f"{BASE}/upload?album={album.id}", data=form(png()))
    image_id = (await reply.json())["images"][0]["id"]
    async with asyncio.timeout(5):
        while (event := (await socket.receive_json())["event"])["type"] != "albums":
            pass
    assert [(a["id"], a["image_ids"]) for a in event["albums"]] == [(album.id, [image_id])]
