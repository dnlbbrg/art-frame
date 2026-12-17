"""The reply of a frame update tells the panel whether the picture is sent again after a turn."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from .panel_support import FakeRuntime, panel_rt  # noqa: F401


async def _update(client: Any, **fields: Any) -> dict[str, Any]:
    await client.send_json_auto_id(
        {"type": "artframe_studio/frame/update", "device_id": "F1", **fields}
    )
    reply: dict[str, Any] = await client.receive_json()
    assert reply["success"], reply
    return reply["result"]


async def test_a_turn_with_a_queued_resend_names_the_new_shape(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(hass)
    rt.queues["F1"].resend = "landscape"
    result = await _update(client, orientation="landscape")
    assert result["turn_resend"] == "landscape"
    assert rt.queues["F1"].turned_from == [0]


async def test_a_turn_without_a_resend_says_none(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(hass)
    result = await _update(client, mounting=90)
    assert result["turn_resend"] is None


async def test_a_setting_that_does_not_turn_the_frame_notes_no_turn(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client: Any
) -> None:
    client = await hass_ws_client(hass)
    result = await _update(client, mat_percent=12.5)
    assert result["turn_resend"] is None
    assert rt.queues["F1"].turned_from == []
