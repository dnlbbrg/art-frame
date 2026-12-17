"""Websocket command library/get: one picture by id, so a link beyond the first page finds it."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from tests.panel_support import FakeRuntime, png, setup_panel


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


async def call(client: Any, payload: dict[str, Any]) -> dict[str, Any]:
    """Send one command and return the reply."""
    await client.send_json_auto_id(payload)
    return await client.receive_json()  # type: ignore[no-any-return]


async def test_library_get_finds_a_picture_beyond_the_first_page(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, hass_read_only_access_token: str
) -> None:
    """A link to an old picture asks for it by id; only an unknown id is not_found."""
    for n in range(3):
        await rt.library.add(png((n, n, n)), title=f"i{n}", source="test")
    client = await hass_ws_client(hass)
    first = (await call(client, {"type": "artframe_studio/library/list", "limit": 1}))["result"]
    older = (await call(client, {"type": "artframe_studio/library/list", "limit": 3}))["result"][
        "images"
    ][-1]
    assert older["id"] not in [i["id"] for i in first["images"]]
    reply = await call(client, {"type": "artframe_studio/library/get", "image_id": older["id"]})
    assert reply["success"]
    assert reply["result"]["id"] == older["id"]
    assert reply["result"]["title"] == older["title"]
    assert reply["result"]["thumb_url"].startswith(
        f"/api/artframe_studio/image/{older['id']}/thumb?authSig="
    )
    assert "edit" not in reply["result"]
    # a picture in the trash is still a picture (the viewer shows it)
    await call(client, {"type": "artframe_studio/library/trash", "image_ids": [older["id"]]})
    reply = await call(client, {"type": "artframe_studio/library/get", "image_id": older["id"]})
    assert reply["result"]["trashed_at"] is not None
    # purged or never there: not_found, which is what the panel calls deleted
    await call(client, {"type": "artframe_studio/library/purge", "image_ids": [older["id"]]})
    reply = await call(client, {"type": "artframe_studio/library/get", "image_id": older["id"]})
    assert not reply["success"]
    assert reply["error"]["code"] == "not_found"
    # a non-admin reads it too, as with library/list
    guest = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await call(
        guest, {"type": "artframe_studio/library/get", "image_id": first["images"][0]["id"]}
    )
    assert reply["success"]
