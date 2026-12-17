"""Number platform: rotation interval."""

from __future__ import annotations

from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.const import EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import ROTATION_MAX_MINUTES, ROTATION_MIN_MINUTES
from .entity import (
    DEFAULT_INTERVAL_MINUTES,
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
    async_update_rotation,
)
from .models import Capability


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the interval of every frame that can receive uploads."""
    async_setup_frame_entities(entry, async_add_entities, lambda e, rt: [RotationInterval(e, rt)])


class RotationInterval(ArtFrameEntity, NumberEntity):
    """Minutes between two rotation changes."""

    _attr_device_class = NumberDeviceClass.DURATION
    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = NumberMode.BOX
    _attr_native_min_value = ROTATION_MIN_MINUTES
    _attr_native_max_value = ROTATION_MAX_MINUTES
    _attr_native_step = 1
    _attr_native_unit_of_measurement = UnitOfTime.MINUTES

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the number."""
        super().__init__(entry, frame_rt, "rotation_interval", Capability.UPLOAD)

    async def async_added_to_hass(self) -> None:
        """Follow the scheduler too."""
        await super().async_added_to_hass()
        self.async_on_remove(self.runtime.scheduler.async_add_listener(self._handle_any))

    @property
    def native_value(self) -> float:
        """Return the configured interval."""
        rotation = self.runtime.scheduler.rotation_for_frame(self.device_id)
        return rotation.interval_minutes if rotation else DEFAULT_INTERVAL_MINUTES

    async def async_set_native_value(self, value: float) -> None:
        """Store the interval; the scheduler validates the request budget."""
        await async_update_rotation(self.runtime, self.device_id, interval_minutes=int(value))
