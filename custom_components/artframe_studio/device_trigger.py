"""Device trigger "battery runs out": the battery runtime falls below a number of days."""

from __future__ import annotations

from homeassistant.components.device_automation import DEVICE_TRIGGER_BASE_SCHEMA
from homeassistant.components.homeassistant.triggers import (
    numeric_state as numeric_state_trigger,
)
from homeassistant.components.homeassistant.triggers.numeric_state import (
    NumericStateTriggerArgument,
)
from homeassistant.const import CONF_BELOW, CONF_ENTITY_ID, CONF_TYPE
from homeassistant.core import CALLBACK_TYPE, HomeAssistant
from homeassistant.helpers import config_validation as cv, entity_registry as er
from homeassistant.helpers.trigger import TriggerActionType, TriggerInfo
from homeassistant.helpers.typing import ConfigType
import probatio

from .const import DOMAIN

TRIGGER_TYPE = "battery_runs_out"
DEFAULT_BELOW_DAYS = 7
MIN_BELOW_DAYS = 1
MAX_BELOW_DAYS = 60
SENSOR_SUFFIX = "_battery_runtime"

TRIGGER_SCHEMA = DEVICE_TRIGGER_BASE_SCHEMA.extend(
    {
        probatio.Required(CONF_ENTITY_ID): cv.entity_id_or_uuid,
        probatio.Required(CONF_TYPE): TRIGGER_TYPE,
        probatio.Optional(CONF_BELOW, default=DEFAULT_BELOW_DAYS): probatio.All(
            probatio.Coerce(float), probatio.Range(min=MIN_BELOW_DAYS, max=MAX_BELOW_DAYS)
        ),
    }
)


async def async_get_triggers(hass: HomeAssistant, device_id: str) -> list[dict[str, str]]:
    """Return one trigger for the battery runtime sensor of a frame."""
    return [
        {
            "platform": "device",
            "domain": DOMAIN,
            "device_id": device_id,
            "entity_id": entry.id,
            CONF_TYPE: TRIGGER_TYPE,
        }
        for entry in er.async_entries_for_device(er.async_get(hass), device_id)
        if entry.platform == DOMAIN and (entry.unique_id or "").endswith(SENSOR_SUFFIX)
    ]


async def async_get_trigger_capabilities(
    hass: HomeAssistant, config: ConfigType
) -> dict[str, probatio.Schema]:
    """Offer the number of days as a field."""
    return {
        "extra_fields": probatio.Schema(
            {
                probatio.Optional(
                    CONF_BELOW, default=DEFAULT_BELOW_DAYS, description={"suffix": "d"}
                ): probatio.All(
                    probatio.Coerce(float), probatio.Range(min=MIN_BELOW_DAYS, max=MAX_BELOW_DAYS)
                )
            }
        )
    }


async def async_attach_trigger(
    hass: HomeAssistant,
    config: ConfigType,
    action: TriggerActionType,
    trigger_info: TriggerInfo,
) -> CALLBACK_TYPE:
    """Fire once when the runtime sensor crosses below the number of days."""
    numeric_state_config = await numeric_state_trigger.async_validate_trigger_config(
        hass,
        {
            NumericStateTriggerArgument.PLATFORM: "numeric_state",
            NumericStateTriggerArgument.ENTITY_ID: config[CONF_ENTITY_ID],
            NumericStateTriggerArgument.BELOW: config[CONF_BELOW],
        },
    )
    return await numeric_state_trigger.async_attach_trigger(
        hass, numeric_state_config, action, trigger_info, platform_type="device"
    )
