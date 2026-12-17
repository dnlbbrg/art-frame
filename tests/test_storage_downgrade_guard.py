"""Going back to 0.1.7 stops it at its first store read, before any queue exists.

0.1.7 reads frame_settings 1.1 and rotations 1.2. It cannot read the rotations of this
version (no `windows`) and, once it fails after its queues were built, its shutdown writes
an empty deliveries file for every frame. A higher major makes it raise
``UnsupportedStorageVersionError`` at the first read and show its store_too_new repair.
"""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store, UnsupportedStorageVersionError
import pytest

from custom_components.artframe_studio.storage import VersionedStore, version_of
from tests.module_fakes import Spy, config_dir, devices_mock, make_entry, mock_deps, spy

__all__ = ["config_dir", "devices_mock", "mock_deps", "spy"]

FIXTURES = Path(__file__).parent / "fixtures" / "stores_v1"
# The (major, minor) of each store as released 0.1.7 declares it (git tag of 0.1.7).
RELEASED_0_1_7 = {"frame_settings": (1, 1), "rotations": (1, 2)}
GUARDED = sorted(RELEASED_0_1_7)
# A rotation exactly as 0.1.7 stores it: `windows` is a required field there.
ROTATION_0_1_7: dict[str, Any] = {
    "id": "r1",
    "target_type": "frame",
    "target_id": "F1",
    "album_id": "A",
    "interval_minutes": 15,
    "windows": [],
    "order": "sequential",
    "enabled": True,
    "name": None,
    "only_when": None,
    "source": "albums",
    "album_ids": ["A"],
    "mode": "rotate",
    "replaces_place": False,
}


def _file_of_0_1_7(name: str) -> dict[str, Any]:
    raw = json.loads((FIXTURES / f"{name}.json").read_text())
    if name == "rotations":
        raw = {**raw, "minor_version": 2, "data": {"rotations": [ROTATION_0_1_7], "played": {}}}
    return raw


async def _read_as_0_1_7(hass: HomeAssistant, name: str) -> Any:
    major, minor = RELEASED_0_1_7[name]
    return await Store(hass, major, f"artframe_studio.{name}", minor_version=minor).async_load()


@pytest.mark.parametrize("name", GUARDED)
def test_guarded_stores_have_a_major_above_what_0_1_7_reads(name: str) -> None:
    assert version_of(name)[0] > RELEASED_0_1_7[name][0]


@pytest.mark.parametrize("name", GUARDED)
async def test_a_0_1_7_file_still_loads_and_is_written_at_the_guard_major(
    hass: HomeAssistant, hass_storage: dict[str, Any], name: str
) -> None:
    raw = _file_of_0_1_7(name)
    hass_storage[raw["key"]] = copy.deepcopy(raw)
    loaded = await VersionedStore(hass, name).async_load()
    assert loaded is not None
    if name == "frame_settings":
        assert loaded == raw["data"]
    else:
        assert loaded["rotations"][0]["rules"] == []
        assert loaded["played"] == {}
    assert (hass_storage[raw["key"]]["version"], hass_storage[raw["key"]]["minor_version"]) == (
        version_of(name)
    )
    with pytest.raises(UnsupportedStorageVersionError):
        await _read_as_0_1_7(hass, name)


async def test_upgrade_setup_leaves_0_1_7_a_frame_settings_file_it_refuses(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    spy: Spy,
    config_dir: Any,
    devices_mock: Any,
) -> None:
    """The first read of 0.1.7 is frame_settings: the setup of this version rewrites it."""
    raw = _file_of_0_1_7("frame_settings")
    hass_storage[raw["key"]] = copy.deepcopy(raw)
    entry = make_entry()
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.LOADED
    assert hass_storage[raw["key"]]["version"] == version_of("frame_settings")[0]
    with pytest.raises(UnsupportedStorageVersionError):
        await _read_as_0_1_7(hass, "frame_settings")
