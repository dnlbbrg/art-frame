"""Websocket command library/tidy and the live event of the tidy."""

from __future__ import annotations

import asyncio
from typing import Any

from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.library_tidy import LibraryTidy
from tests.panel_support import FakeQueue, FakeRuntime, FakeScheduler, panel_rt  # noqa: F401

from .tidy_support import fat, legacy

TIDY = "artframe_studio/library/tidy"
SUMMARY = {
    "pictures", "bytes_before", "bytes_after", "smaller", "titled", "groups", "merged", "held",
    "failed",
}  # fmt: skip
STATUS = {
    "state", "phase", "done", "total", "started_at", "finished_at", "error", "pending", "plan",
    "result",
}  # fmt: skip


@pytest.fixture(autouse=True)
def repointing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Let the fake queues and scheduler take a merge's repoint."""
    for fake in (FakeQueue, FakeScheduler):
        monkeypatch.setattr(fake, "repoint_image", lambda self, old, new: None, raising=False)


async def _call(client: Any, payload: dict[str, Any]) -> dict[str, Any]:
    await client.send_json_auto_id(payload)
    return await client.receive_json()  # type: ignore[no-any-return]


async def _settle(tidy: LibraryTidy) -> None:
    if tidy._task is not None:
        await asyncio.wait({tidy._task})


@pytest.fixture(name="tidy")
async def installed_tidy(hass: HomeAssistant, rt: FakeRuntime) -> LibraryTidy:
    tidy = LibraryTidy(hass, rt)
    rt.tidy = tidy
    return tidy


async def test_tidy_actions_are_admin_only(
    hass: HomeAssistant,
    rt: FakeRuntime,
    tidy: LibraryTidy,
    hass_ws_client: Any,
    hass_read_only_access_token: str,
) -> None:
    await legacy(rt.library, fat(1))
    client = await hass_ws_client(hass, hass_read_only_access_token)
    for action in ("status", "check", "apply", "stop"):
        reply = await _call(client, {"type": TIDY, "action": action})
        assert not reply["success"] and reply["error"]["code"] == "unauthorized"
    assert not tidy.running and tidy.status(lambda p: p)["state"] == "idle"


async def test_status_shape_matches_the_contract(
    hass: HomeAssistant, rt: FakeRuntime, tidy: LibraryTidy, hass_ws_client: Any
) -> None:
    await legacy(rt.library, fat(1))
    await legacy(rt.library, fat(1, quality=90))
    client = await hass_ws_client(hass)
    idle = (await _call(client, {"type": TIDY, "action": "status"}))["result"]
    assert set(idle) == STATUS and idle["plan"] is None and idle["state"] == "idle"
    await _call(client, {"type": TIDY, "action": "check"})
    await _settle(tidy)
    checked = (await _call(client, {"type": TIDY, "action": "status"}))["result"]
    plan = checked["plan"]
    assert (
        set(plan) == {"made_at", "summary", "titles", "groups"} and set(plan["summary"]) == SUMMARY
    )
    assert {tuple(sorted(t)) for t in plan["titles"]} == {("after", "before", "image_id")}
    (group,) = plan["groups"]
    assert set(group) == {"keeper", "others", "distance"}
    assert group["keeper"]["thumb_url"].startswith("/api/artframe_studio/image/")
    assert "authSig" in group["keeper"]["thumb_url"]
    await _call(client, {"type": TIDY, "action": "apply"})
    await _settle(tidy)
    done = (await _call(client, {"type": TIDY, "action": "status"}))["result"]
    assert (done["state"], done["plan"], set(done["result"])) == ("done", None, SUMMARY)


async def test_second_start_while_running_returns_the_status(
    hass: HomeAssistant, rt: FakeRuntime, tidy: LibraryTidy, hass_ws_client: Any
) -> None:
    for seed in (1, 2, 3):
        await legacy(rt.library, fat(seed))
    started, release = asyncio.Event(), asyncio.Event()
    real = tidy._look_apply

    async def slow(image_id: str) -> None:
        started.set()
        await release.wait()
        await real(image_id)

    tidy._look_apply = slow
    client = await hass_ws_client(hass)
    first = (await _call(client, {"type": TIDY, "action": "apply"}))["result"]
    await started.wait()
    task = tidy._task
    for action in ("apply", "check"):
        again = await _call(client, {"type": TIDY, "action": action})
        assert again["success"] and again["result"]["state"] == "running"
        assert again["result"]["started_at"] == first["started_at"] and tidy._task is task
    release.set()
    await _settle(tidy)
    assert tidy.status(lambda p: p)["state"] == "done"


async def test_live_event_tidy_reaches_admins_only(
    hass: HomeAssistant,
    rt: FakeRuntime,
    tidy: LibraryTidy,
    hass_ws_client: Any,
    hass_read_only_access_token: str,
) -> None:
    await legacy(rt.library, fat(1))
    admin = await hass_ws_client(hass)
    user = await hass_ws_client(hass, hass_read_only_access_token)
    for client in (admin, user):
        await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
        assert (await client.receive_json())["success"]
    await tidy.apply()
    await _settle(tidy)
    await hass.async_block_till_done()
    events = []
    while True:
        message = await asyncio.wait_for(admin.receive_json(), 2)
        if message["type"] == "event" and message["event"]["type"] == "tidy":
            events.append(message["event"]["status"])
            if events[-1]["state"] == "done":
                break
    assert set(events[0]) == STATUS and events[-1]["result"] is not None
    await user.send_json_auto_id({"type": "ping"})
    seen = []
    while True:
        message = await user.receive_json()
        if message["type"] == "pong":
            break
        seen.append(message)
    assert [m for m in seen if m["type"] == "event" and m["event"]["type"] == "tidy"] == []
