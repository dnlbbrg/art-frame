"""The sidebar item follows the integration: kept over a reload, gone when disabled or removed."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from homeassistant.config_entries import ConfigEntryDisabler
from homeassistant.core import HomeAssistant
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio import panel
from custom_components.artframe_studio.const import PANEL_URL_PATH
from tests.module_fakes import (
    Spy,
    config_dir,
    devices_mock,
    mock_deps,
    setup_integration,
    spy,
)

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]


async def test_a_reload_keeps_the_panel_but_disabling_or_removing_takes_it_away(
    hass: HomeAssistant,
    spy: Spy,
    config_dir,
    devices_mock: AiohttpClientMocker,
) -> None:
    """Reload leaves the item, disabling and removing take it, enabling again brings it back.

    Seen failing: without the removal in async_unload_entry and async_remove_entry the sidebar
    item stays, and without the registration in async_setup_entry it stays gone after enabling.
    """
    entry = await setup_integration(hass)
    assert spy.panel == {"registered": 1}
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    assert spy.panel == {"registered": 2}

    await hass.config_entries.async_set_disabled_by(entry.entry_id, ConfigEntryDisabler.USER)
    await hass.async_block_till_done()
    assert spy.panel == {"registered": 2, "removed": 1}
    await hass.config_entries.async_set_disabled_by(entry.entry_id, None)
    await hass.async_block_till_done()
    assert spy.panel == {"registered": 3, "removed": 1}

    await hass.config_entries.async_remove(entry.entry_id)
    await hass.async_block_till_done()
    assert spy.panel["removed"] == 2


async def test_the_panel_module_takes_the_sidebar_item_back_and_registers_it_again(
    hass: HomeAssistant,
) -> None:
    """The item is removed once, static paths are registered once, a new setup registers the item.

    Seen failing: without async_remove_panel no sidebar item is removed, and with the static
    paths registered again after a removal Home Assistant would refuse the second registration.
    """
    hass.http = SimpleNamespace(async_register_static_paths=AsyncMock())  # type: ignore[assignment]
    with (
        patch.object(panel.panel_custom, "async_register_panel", new=AsyncMock()) as register,
        patch.object(panel.frontend, "add_extra_js_url") as add_js,
        patch.object(panel.frontend, "async_remove_panel", new=MagicMock()) as remove,
    ):
        await panel.async_register_panel(hass)
        await panel.async_register_panel(hass)
        assert register.await_count == 1
        panel.async_remove_panel(hass)
        panel.async_remove_panel(hass)
        remove.assert_called_once_with(hass, PANEL_URL_PATH)
        await panel.async_register_panel(hass)
        assert register.await_count == 2
        assert hass.http.async_register_static_paths.await_count == 1  # type: ignore[attr-defined]
        assert add_js.call_count == 1
