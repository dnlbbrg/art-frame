"""The "battery runs out" device trigger."""

from __future__ import annotations

from homeassistant.components.device_automation import DeviceAutomationType
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
import probatio as vol
import pytest
from pytest_homeassistant.common import async_get_device_automations, async_mock_service

from custom_components.artframe_studio import device_trigger
from custom_components.artframe_studio.const import DOMAIN

from .test_entities import GEN1, GEN2, setup_entry

SENSOR = "sensor.living_room_battery_runtime"


async def _device_and_entity(hass: HomeAssistant) -> tuple[dr.DeviceEntry, er.RegistryEntry]:
    device = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, GEN2.device_id), "hub")
    assert device is not None
    entity = er.async_get(hass).async_get(SENSOR)
    assert entity is not None
    return device, entity


def _trigger(device: dr.DeviceEntry, entity: er.RegistryEntry, **extra: float) -> dict[str, object]:
    return {
        "platform": "device",
        "domain": DOMAIN,
        "device_id": device.id,
        "entity_id": entity.id,
        "type": "battery_runs_out",
        **extra,
    }


async def test_lists_battery_runs_out_per_frame(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN1, GEN2])
    assert await async_setup_component(hass, "device_automation", {})
    devices = dr.async_get(hass)
    registry = er.async_get(hass)
    for frame in (GEN1, GEN2):
        device = devices.async_get_device_by_identifier((DOMAIN, frame.device_id), "hub")
        assert device is not None
        triggers = await async_get_device_automations(hass, DeviceAutomationType.TRIGGER, device.id)
        ours = [t for t in triggers if t["domain"] == DOMAIN]
        assert [t["type"] for t in ours] == ["battery_runs_out"]
        entity = registry.async_get(ours[0]["entity_id"])
        assert entity is not None and entity.unique_id == f"{frame.device_id}_battery_runtime"


async def test_fires_once_when_crossing_below(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    device, entity = await _device_and_entity(hass)
    calls = async_mock_service(hass, "test", "automation")
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "trigger": _trigger(device, entity, below=7),
                "action": {"service": "test.automation"},
            }
        },
    )
    hass.states.async_set(SENSOR, "12")
    await hass.async_block_till_done()
    assert calls == []
    hass.states.async_set(SENSOR, "6")
    await hass.async_block_till_done()
    assert len(calls) == 1
    for days in ("5", "4"):
        hass.states.async_set(SENSOR, days)
        await hass.async_block_till_done()
    assert len(calls) == 1
    # Charged: the runtime is long again, so the next crossing fires again.
    hass.states.async_set(SENSOR, "40")
    hass.states.async_set(SENSOR, "3")
    await hass.async_block_till_done()
    assert len(calls) == 2


async def test_stale_does_not_refire(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    device, entity = await _device_and_entity(hass)
    calls = async_mock_service(hass, "test", "automation")
    assert await async_setup_component(
        hass,
        "automation",
        {
            "automation": {
                "trigger": _trigger(device, entity, below=7),
                "action": {"service": "test.automation"},
            }
        },
    )
    hass.states.async_set(SENSOR, "8")
    hass.states.async_set(SENSOR, "6")
    await hass.async_block_till_done()
    assert len(calls) == 1
    # No poll for days: the held cautious end counts down, and attribute writes change nothing.
    for days, status in (("6", "stale"), ("5", "stale"), ("5", "stale"), ("4", "stale")):
        hass.states.async_set(SENSOR, days, {"status": status})
        await hass.async_block_till_done()
    assert len(calls) == 1


async def test_capabilities_offer_days() -> None:
    caps = await device_trigger.async_get_trigger_capabilities(None, {})  # type: ignore[arg-type]
    schema = caps["extra_fields"]
    assert schema({}) == {"below": 7}
    assert schema({"below": "14"}) == {"below": 14.0}
    for bad in (0, 61):
        with pytest.raises(vol.Invalid):
            schema({"below": bad})
    # The base schema carries the same default and bounds.
    base = device_trigger.TRIGGER_SCHEMA(
        {
            "platform": "device",
            "domain": DOMAIN,
            "device_id": "d",
            "entity_id": "sensor.x",
            "type": "battery_runs_out",
        }
    )
    assert base["below"] == 7
