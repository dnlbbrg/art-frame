"""Sidebar panel, static files and the one-time setup of the panel backend."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.util.hass_dict import HassKey

from .const import DOMAIN, PANEL_COMPONENT, PANEL_URL_PATH, STATIC_URL
from .http import async_register_views
from .system_health import bundle_hash
from .websocket import async_register_commands

HERE = Path(__file__).parent
# Bundle and lazy chunks are served from here under STATIC_URL.
FRONTEND_DIR = HERE / "frontend"
BACKGROUNDS_DIR = HERE / "backgrounds"
# Raster textures the frame is drawn with (wood grain), served outside the JS bundle.
MATERIALS_DIR = HERE / "materials"
ICONS_MODULE = "artframe-icons.js"
# Registered by ICONS_MODULE (frontend/src/icons.ts).
SIDEBAR_ICON = "artframe:mark"
DATA_PANEL: HassKey[bool] = HassKey(f"{DOMAIN}_panel_registered")
# Static paths cannot be taken back, so they are registered once per run whatever the panel does.
DATA_STATIC: HassKey[bool] = HassKey(f"{DOMAIN}_static_registered")


def _bundle_hash(name: str = "artframe-studio.js") -> str:
    """Return a cache-busting token, stable until the bundle changes."""
    return bundle_hash(name, FRONTEND_DIR)


async def _register_static(hass: HomeAssistant) -> None:
    """Serve the bundle, backgrounds and materials and load the icon set, once per run."""
    if hass.data.get(DATA_STATIC):
        return
    hass.data[DATA_STATIC] = True
    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(STATIC_URL, str(FRONTEND_DIR)),
            StaticPathConfig(f"{STATIC_URL}/backgrounds", str(BACKGROUNDS_DIR)),
            StaticPathConfig(f"{STATIC_URL}/materials", str(MATERIALS_DIR)),
        ]
    )
    # The icon set loads on every page, so the sidebar draws the brand mark before the panel opens.
    icons_version = await hass.async_add_executor_job(_bundle_hash, ICONS_MODULE)
    frontend.add_extra_js_url(hass, f"{STATIC_URL}/{ICONS_MODULE}?v={icons_version}")


def async_remove_panel(hass: HomeAssistant) -> None:
    """Take the sidebar item away, for an integration that is removed or disabled."""
    if hass.data.pop(DATA_PANEL, False):
        frontend.async_remove_panel(hass, PANEL_URL_PATH)


async def async_register_panel(hass: HomeAssistant) -> None:
    """Register static paths and the sidebar panel, again after a removal.

    A missing frontend directory is fine: Home Assistant then serves 404 for the bundle.
    """
    if hass.data.get(DATA_PANEL):
        return
    hass.data[DATA_PANEL] = True
    await _register_static(hass)
    version = await hass.async_add_executor_job(_bundle_hash)
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_COMPONENT,
        module_url=f"{STATIC_URL}/artframe-studio.js?v={version}",
        sidebar_title="Art Frames",
        sidebar_icon=SIDEBAR_ICON,
        require_admin=False,
        embed_iframe=False,
    )


async def async_setup(hass: HomeAssistant) -> None:
    """Register websocket commands, HTTP views and the panel. Safe to call repeatedly."""
    async_register_commands(hass)
    async_register_views(hass)
    await async_register_panel(hass)
