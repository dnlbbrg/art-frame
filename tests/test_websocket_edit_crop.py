"""Websocket test for saving an edit whose crop centre lies just outside the photo."""

from __future__ import annotations

from pathlib import Path

from homeassistant.core import HomeAssistant
import pytest

from tests.panel_support import FakeRuntime, png, setup_panel
from tests.test_websocket import _recipe, call


@pytest.fixture
async def rt(hass: HomeAssistant, tmp_path: Path) -> FakeRuntime:
    """Return the installed fake runtime."""
    return await setup_panel(hass, tmp_path)


async def test_save_edit_takes_a_crop_centre_just_outside_the_photo(
    hass: HomeAssistant, rt: FakeRuntime, hass_ws_client
) -> None:
    """A strong keystone and a deep zoom at the top edge put the centre slightly below 0."""
    image = await rt.library.add(png((1, 2, 3)), title="a", source="test")
    client = await hass_ws_client(hass)
    geometry = {
        "rot90": 0,
        "flip_h": False,
        "flip_v": False,
        "straighten": 0,
        "perspective": {"v": 100, "h": 0},
    }
    crop = {"cx": 0.5, "cy": -0.0202, "size": 0.25, "ar": "frame", "made_for": "portrait"}
    recipe = _recipe(geometry=geometry, crops={"3:4": crop}, focal_o=[0.5, -0.0202])
    save = {"type": "artframe_studio/library/save_edit", "image_id": image.id, "base_rev": 0}
    reply = await call(client, save | {"recipe": recipe})
    assert reply["success"], reply
    assert reply["result"]["recipe"]["crops"]["3:4"]["cy"] == -0.0202
    # far outside the corrected photo stays refused
    far = _recipe(crops={"3:4": crop | {"cy": -1.5}})
    assert not (await call(client, save | {"base_rev": 1, "recipe": far}))["success"]
