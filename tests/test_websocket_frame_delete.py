"""The panel's album view and its delete command: wire shapes, refusals and who may call them."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio import frame_sync
from custom_components.artframe_studio.api.app_frame import FrameStorage
from custom_components.artframe_studio.api.errors import ApiError
from tests.album_app import AlbumApp, album_entry
from tests.panel_support import FakeRuntime, panel_rt, png

__all__ = ["panel_rt"]

ALBUM = {"type": "artframe_studio/frame/album", "device_id": "F1"}
DELETE = {"type": "artframe_studio/frame/delete", "device_id": "F1"}


async def call(client: Any, payload: dict[str, Any]) -> dict[str, Any]:
    """Send one command and return the reply."""
    await client.send_json_auto_id(payload)
    return await client.receive_json()  # type: ignore[no-any-return]


@pytest.fixture
def app(hass: HomeAssistant, rt: FakeRuntime) -> AlbumApp:
    """Three pictures on F1, the newest on display, with a real sync."""
    coordinator: Any = rt.coordinators["F1"]
    coordinator.frame = rt.frames["F1"]
    sync = frame_sync.FrameSync(hass, coordinator, rt.library, None, frame_sync.SyncPacer(hass))
    rt.syncs["F1"] = sync
    rt.app = AlbumApp({"F1": [album_entry(n) for n in (3, 2, 1)]}, selected=43)
    return rt.app


async def _fetch(hass: HomeAssistant, url: str) -> bytes:
    return png((int(url[-1]) * 40, 10, 10))


async def test_the_album_says_what_can_be_deleted(hass, rt, app, hass_ws_client) -> None:
    client = await hass_ws_client(hass)
    rt.syncs["F1"].map.pending = {2}
    rt.syncs["F1"].map.unknown = {7, 8}
    result = (await call(client, ALBUM))["result"]
    assert [(e["album_id"], e["pending"], e["deletable"]) for e in result["entries"]] == [
        (3, False, "on_display"),
        (2, True, "yes"),
        (1, False, "yes"),
    ]
    assert (result["unknown_stored"], result["capacity"]) == (2, 10)


async def test_signing_the_album_anew_keeps_the_marks_and_asks_nothing(
    hass, rt, app, hass_ws_client
) -> None:
    client = await hass_ws_client(hass)
    first = (await call(client, ALBUM))["result"]

    async def asked(device_id: str) -> FrameStorage:
        raise AssertionError("no app request may go out")

    with patch.object(app, "frame_storage", asked):
        again = (await call(client, {**ALBUM, "fresh": False}))["result"]
    assert [e["deletable"] for e in again["entries"]] == [e["deletable"] for e in first["entries"]]


async def test_the_album_follows_the_display_while_the_selected_one_waits(
    hass, rt, app, hass_ws_client
) -> None:
    client = await hass_ws_client(hass)
    app.albums["F1"][0] = album_entry(3, on_frame=False)

    async def waiting(device_id: str) -> FrameStorage:
        return FrameStorage(43, frozenset({41, 42}))

    sync_map = rt.syncs["F1"].map
    with patch.object(app, "frame_storage", waiting):
        for shown, expected in ((41, "yes"), (None, "on_display")):
            sync_map.shown = shown
            entries = (await call(client, ALBUM))["result"]["entries"]
            marks = {e["album_id"]: e["deletable"] for e in entries}
            assert marks == {
                3: "on_display",
                2: expected,
                1: "on_display" if shown == 41 else "yes",
            }


async def test_the_album_is_shown_without_a_storage_reading(hass, rt, app, hass_ws_client) -> None:
    client = await hass_ws_client(hass)

    async def failing(device_id: str) -> FrameStorage:
        raise ApiError("no")

    with patch.object(app, "frame_storage", failing):
        result = (await call(client, ALBUM))["result"]
    assert {e["deletable"] for e in result["entries"]} == {"yes"}
    assert result["unknown_stored"] == 0


@pytest.mark.parametrize("pick", [{"album_id": 1}, {"which": "oldest"}, {"image_id": None}])
async def test_a_delete_answers_its_index_and_state(hass, rt, app, hass_ws_client, pick) -> None:
    client = await hass_ws_client(hass)
    with patch.object(frame_sync, "fetch_bytes", _fetch):
        if "image_id" in pick:
            sync = rt.syncs["F1"]
            await sync.import_entries([album_entry(1)], strict=True)
            pick = {"image_id": sync.library_copy(1)[0]}
        reply = await call(client, {**DELETE, **pick})
    assert reply["result"] == {"deleted_index": 41, "remaining": 2, "state": "done"}
    assert app.forgotten == [("F1", 41)]


@pytest.mark.parametrize(
    ("pick", "key"),
    [({"album_id": 3}, "picture_on_display"), ({"album_id": 99}, "delete_not_found")],
)
async def test_a_refused_delete_names_the_reason(hass, rt, app, hass_ws_client, pick, key) -> None:
    client = await hass_ws_client(hass)
    with patch.object(frame_sync, "fetch_bytes", _fetch):
        reply = await call(client, {**DELETE, **pick})
    assert reply["error"]["translation_key"] == key
    assert app.released == []


@pytest.mark.parametrize("pick", [{}, {"album_id": 1, "which": "oldest"}, {"album_id": "1"}])
async def test_exactly_one_choice_is_accepted(hass, rt, app, hass_ws_client, pick) -> None:
    client = await hass_ws_client(hass)
    reply = await call(client, {**DELETE, **pick})
    assert reply["error"]["code"] == "invalid_format"
    assert app.released == []
