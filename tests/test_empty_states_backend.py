"""Empty states backend: the bootstrap entry id and the library retained repair."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.setup import async_setup_component
from pytest_homeassistant.common import MockConfigEntry

from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.repairs import async_raise_library_retained
from custom_components.artframe_studio.websocket import async_register_commands
from tests.panel_support import FakeRuntime, setup_panel


async def _bootstrap(hass: HomeAssistant, hass_ws_client: Any) -> dict[str, Any]:
    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": f"{DOMAIN}/bootstrap"})
    reply = await client.receive_json()
    assert reply["success"]
    return reply["result"]  # type: ignore[no-any-return]


async def test_bootstrap_carries_the_entry_id_of_the_loaded_entry(
    hass: HomeAssistant, tmp_path: Path, hass_ws_client: Any
) -> None:
    rt: FakeRuntime = await setup_panel(hass, tmp_path)
    assert rt is not None
    (entry,) = hass.config_entries.async_entries(DOMAIN)
    result = await _bootstrap(hass, hass_ws_client)
    assert result["configured"] is True
    assert result["entry_id"] == entry.entry_id


async def test_bootstrap_of_an_entry_that_is_not_loaded_still_names_it(
    hass: HomeAssistant, hass_ws_client: Any
) -> None:
    await async_setup_component(hass, "websocket_api", {})
    async_register_commands(hass)
    entry = MockConfigEntry(domain=DOMAIN, title="Art", data={})
    entry.add_to_hass(hass)
    result = await _bootstrap(hass, hass_ws_client)
    assert result["configured"] is False
    assert result["entry_id"] == entry.entry_id


async def test_bootstrap_without_any_entry_has_no_entry_id(
    hass: HomeAssistant, hass_ws_client: Any
) -> None:
    await async_setup_component(hass, "websocket_api", {})
    async_register_commands(hass)
    result = await _bootstrap(hass, hass_ws_client)
    assert result["entry_id"] is None


async def test_j1_library_retained_issue_carries_count_and_path(hass: HomeAssistant) -> None:
    async_raise_library_retained(hass, "/config/.storage/artframe_studio", 10)
    issue = ir.async_get(hass).async_get_issue(DOMAIN, "library_retained_after_removal")
    assert issue is not None
    assert {
        k: v for k, v in issue.translation_placeholders.items() if not k.startswith("help_")
    } == {
        "path": "/config/.storage/artframe_studio",
        "count": "10",
    }
