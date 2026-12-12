"""The walnut grain tiles are served outside the JS bundle, next to the backgrounds."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

from custom_components.artframe_studio import panel
from custom_components.artframe_studio.const import STATIC_URL


async def test_materials_folder_is_a_registered_static_path() -> None:
    hass = MagicMock()
    hass.data = {}
    hass.http.async_register_static_paths = AsyncMock()
    hass.async_add_executor_job = AsyncMock(return_value="v")
    with (
        patch.object(panel.panel_custom, "async_register_panel", new_callable=AsyncMock),
        patch.object(panel.frontend, "add_extra_js_url"),
    ):
        await panel.async_register_panel(hass)
    configs = hass.http.async_register_static_paths.await_args.args[0]
    served = {c.url_path: c.path for c in configs}
    assert served[f"{STATIC_URL}/materials"] == str(panel.MATERIALS_DIR)


def test_both_grain_tiles_ship_and_stay_small() -> None:
    for name in ("walnut-grain-h.webp", "walnut-grain-v.webp"):
        tile = Path(panel.MATERIALS_DIR) / name
        assert tile.is_file(), name
        # loaded once per session and cached; a sharp tile is worth the bytes
        # (the wall photos are far larger)
        assert tile.stat().st_size < 100_000, name
