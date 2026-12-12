"""System health reports the running versions."""

from __future__ import annotations

from pathlib import Path

from homeassistant.const import __version__ as HA_VERSION
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
from pytest_homeassistant.common import get_system_health_info

from custom_components.artframe_studio import system_health
from custom_components.artframe_studio.const import DOMAIN


async def test_system_health_reports_versions(hass: HomeAssistant) -> None:
    hass.config.components.add(DOMAIN)
    assert await async_setup_component(hass, "system_health", {})
    await hass.async_block_till_done()
    info = await get_system_health_info(hass, DOMAIN)
    assert info["ha_version"] == HA_VERSION
    assert info["version"]
    assert len(info["bundle"]) == 12 or info["bundle"] == "dev"


def test_bundle_hash_follows_the_file(tmp_path: Path) -> None:
    (tmp_path / "artframe-studio.js").write_bytes(b"one")
    first = system_health.bundle_hash(directory=tmp_path)
    (tmp_path / "artframe-studio.js").write_bytes(b"two")
    assert system_health.bundle_hash(directory=tmp_path) != first
    assert system_health.bundle_hash("missing.js", tmp_path) == "dev"
