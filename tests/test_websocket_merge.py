"""Websocket commands library/merge and library/keep_apart."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import LibraryImage
from tests.panel_support import FakeQueue, FakeRuntime, FakeScheduler, panel_rt  # noqa: F401
from tests.photo_support import jpeg

MERGE = "artframe_studio/library/merge"
APART = "artframe_studio/library/keep_apart"


@pytest.fixture(autouse=True)
def repointing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Let the fake queues and scheduler take a merge's repoint and record it."""

    def repoint_image(self: Any, old: str, new: str) -> None:
        self.__dict__.setdefault("repointed", []).append((old, new))

    monkeypatch.setattr(FakeQueue, "repoint_image", repoint_image, raising=False)
    monkeypatch.setattr(FakeScheduler, "repoint_image", repoint_image, raising=False)


async def _call(client: Any, payload: dict[str, Any]) -> dict[str, Any]:
    await client.send_json_auto_id(payload)
    return await client.receive_json()  # type: ignore[no-any-return]


async def _pictures(library: Library, count: int) -> list[LibraryImage]:
    return [
        (await library.add_upload(jpeg((800, 600), seed), title=None, source="upload")).image
        for seed in range(1, count + 1)
    ]


async def test_merge_and_keep_apart_are_admin_only(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any, hass_read_only_access_token: str
) -> None:
    one, two = await _pictures(rt.library, 2)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    for payload in (
        {"type": MERGE, "image_ids": [one.id, two.id]},
        {"type": APART, "image_ids": [one.id, two.id]},
    ):
        reply = await _call(client, payload)
        assert not reply["success"] and reply["error"]["code"] == "unauthorized"
    assert (await rt.library.get(two.id)).trashed_at is None
    assert not rt.library.kept_apart(one.id, two.id)


async def test_merge_answers_keeper_and_trashed_and_repoints_the_queues(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    one, two, three = await _pictures(rt.library, 3)
    await rt.library.keep_apart(one.id, two.id)
    client = await hass_ws_client(hass)
    reply = await _call(client, {"type": MERGE, "image_ids": [one.id, two.id, three.id]})
    assert reply["success"]
    result = reply["result"]
    assert set(result) == {"keeper_id", "trashed_ids", "held_ids"}
    assert result["keeper_id"] == one.id and sorted(result["trashed_ids"]) == sorted(
        [two.id, three.id]
    )
    assert result["held_ids"] == []
    # A person's merge clears the pair they kept apart earlier.
    assert not rt.library.kept_apart(one.id, two.id)
    assert (await rt.library.get(two.id)).merged_into == one.id
    assert sorted(old for old, _new in rt.queues["F1"].repointed) == sorted(  # type: ignore[attr-defined]
        [two.id, three.id]
    )


async def test_merge_reports_a_held_picture(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    one, two = await _pictures(rt.library, 2)
    rt.library.pin(two.id, "delivery")
    client = await hass_ws_client(hass)
    reply = await _call(client, {"type": MERGE, "image_ids": [one.id, two.id]})
    assert reply["result"] == {"keeper_id": one.id, "trashed_ids": [], "held_ids": [two.id]}


async def test_merge_refuses_unknown_and_too_few_pictures(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    one, two = await _pictures(rt.library, 2)
    client = await hass_ws_client(hass)
    unknown = await _call(client, {"type": MERGE, "image_ids": [one.id, "nope"]})
    assert unknown["error"]["code"] == "not_found"
    same = await _call(client, {"type": MERGE, "image_ids": [one.id, one.id]})
    assert same["error"]["code"] == "invalid_format"
    await rt.library.trash(two.id)
    trashed = await _call(client, {"type": MERGE, "image_ids": [one.id, two.id]})
    assert trashed["error"]["code"] == "invalid_format"
    single = await _call(client, {"type": MERGE, "image_ids": [one.id]})
    assert single["error"]["code"] == "invalid_format"
    many = await _call(client, {"type": MERGE, "image_ids": [f"id{n}" for n in range(13)]})
    assert not many["success"]


async def test_keep_apart_is_saved_and_refuses_unknown_pictures(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    one, two = await _pictures(rt.library, 2)
    client = await hass_ws_client(hass)
    reply = await _call(client, {"type": APART, "image_ids": [two.id, one.id]})
    assert reply["success"] and reply["result"] is None
    assert rt.library.kept_apart(one.id, two.id)
    unknown = await _call(client, {"type": APART, "image_ids": [one.id, "nope"]})
    assert unknown["error"]["code"] == "not_found"
    for ids in ([one.id, one.id], [one.id], [one.id, two.id, "third"]):
        refused = await _call(client, {"type": APART, "image_ids": ids})
        assert refused["error"]["code"] == "invalid_format"
