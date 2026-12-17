"""The panel's live subscription and first load keep their data through reloads and races."""

from __future__ import annotations

import asyncio
from dataclasses import replace
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
import pytest

from custom_components.artframe_studio.runtime import async_notify_runtime
from tests.conditions_support import make_engine
from tests.panel_support import FakeRuntime, install_runtime, png, setup_panel
from tests.rule_support import entity_condition
from tests.test_scheduler import _rotation


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


async def _next(client: Any) -> dict[str, Any]:
    """Return the next message; a missing one fails the test instead of hanging it."""
    async with asyncio.timeout(2):
        return await client.receive_json()  # type: ignore[no-any-return]


async def _subscribe(hass: HomeAssistant, hass_ws_client: Any) -> Any:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/subscribe"})
    assert (await _next(client))["success"]
    return client


async def _reload(hass: HomeAssistant, tmp_path: Path, engine: Any = None) -> FakeRuntime:
    """Replace the loaded runtime the way an entry reload does, and announce it."""
    old_entry = hass.config_entries.async_entries("artframe_studio")[0]
    old_entry.mock_state(hass, ConfigEntryState.NOT_LOADED)
    async_notify_runtime(hass, None)
    new = await install_runtime(hass, tmp_path / "second")
    new.scheduler.conditions = engine  # type: ignore[attr-defined]
    async_notify_runtime(hass, new)
    return new


async def test_subscription_follows_the_entry_through_a_reload(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, tmp_path: Path
) -> None:
    client = await _subscribe(hass, hass_ws_client)
    new = await _reload(hass, tmp_path)

    assert (await _next(client))["event"] == {"type": "reloaded"}
    status = new.coordinators["F1"].data
    assert status is not None
    new.coordinators["F1"].push(replace(status, battery=7))  # type: ignore[attr-defined]
    pushed = await _next(client)
    assert pushed["event"]["type"] == "frame"
    assert pushed["event"]["entry"]["status"]["battery"] == 7

    delivery = await new.queues["F1"].submit("x", priority=0, source="t")
    new.queues["F1"].push(delivery)  # type: ignore[attr-defined]
    seen = await _next(client)
    assert seen["event"]["type"] == "delivery"
    assert seen["event"]["delivery"]["id"] == delivery.id

    # the dead runtime lost its listeners, the new one's usage marker is the next event
    assert not rt.coordinators["F1"].listeners  # type: ignore[attr-defined]
    assert not rt.limiter.listeners  # type: ignore[attr-defined]
    new.limiter.listeners[0](new.limiter.usage_snapshot())  # type: ignore[attr-defined]
    assert (await _next(client))["event"]["type"] == "usage"


async def test_condition_status_is_pushed_from_the_new_runtime_after_a_reload(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, tmp_path: Path
) -> None:
    hass.states.async_set("input_boolean.guest", "off")
    old = make_engine(hass)
    rt.scheduler.conditions = old  # type: ignore[attr-defined]
    await old.async_load()
    client = await _subscribe(hass, hass_ws_client)

    engine = make_engine(hass)
    await engine.async_load()
    new = await _reload(hass, tmp_path, engine)
    assert (await _next(client))["event"] == {"type": "reloaded"}
    await new.scheduler.upsert(_rotation(conditions=entity_condition("input_boolean.guest")))
    engine.watch(new.scheduler.rotations())
    hass.states.async_set("input_boolean.guest", "on")
    event = (await _next(client))["event"]
    while event["type"] != "rotation_status":  # the upsert's own events come first
        event = (await _next(client))["event"]
    assert event["status"]["r1"]["holds"] is True
    engine.unload()
    old.unload()


async def test_collection_changes_after_a_reload_answer_from_the_new_runtime(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, tmp_path: Path
) -> None:
    from custom_components.artframe_studio.runtime import (  # noqa: PLC0415
        async_notify_library,
    )

    client = await _subscribe(hass, hass_ws_client)
    new = await _reload(hass, tmp_path)
    assert (await _next(client))["event"]["type"] == "reloaded"
    # a picture only the new runtime's library knows: the old library would skip its id
    image = await new.library.add(png(), title="fresh", source="test")
    async_notify_library(hass, "upsert", [image.id])
    event = (await _next(client))["event"]
    assert event["type"] == "library"
    assert [i["title"] for i in event["images"]] == ["fresh"]


async def test_unsubscribing_ends_the_reload_listener(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client, tmp_path: Path
) -> None:
    client = await _subscribe(hass, hass_ws_client)
    await client.send_json_auto_id({"type": "unsubscribe_events", "subscription": 1})
    assert (await _next(client))["success"]
    new = await _reload(hass, tmp_path)
    assert not new.coordinators["F1"].listeners  # type: ignore[attr-defined]


async def test_bootstrap_reply_includes_what_changed_while_it_was_built(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    image = await rt.library.add(png(), title="a", source="test")
    real_list = rt.places.list

    async def list_places() -> Any:
        # a delivery lands while the reply still waits for the places
        await rt.queues["F1"].submit(image.id, priority=0, source="t")
        return await real_list()

    rt.places.list = list_places  # type: ignore[method-assign]
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "artframe_studio/bootstrap"})
    reply = await _next(client)
    assert reply["success"]
    assert len(reply["result"]["deliveries"]) == 1
