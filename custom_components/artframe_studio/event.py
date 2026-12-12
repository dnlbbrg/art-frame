"""Event platform: outcome of every delivery."""

from __future__ import annotations

from homeassistant.components.event import EventEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
)
from .models import Capability, Delivery, DeliveryPhase

EVENT_TYPES = {
    DeliveryPhase.SHOWN: "shown",
    DeliveryPhase.REPLACED: "replaced",
    DeliveryPhase.FAILED: "failed",
}


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the image event of every frame that can receive uploads."""
    async_setup_frame_entities(entry, async_add_entities, lambda e, rt: [ImageEvent(e, rt)])


class ImageEvent(ArtFrameEntity, EventEntity):
    """Fires when a delivery ends shown, replaced or failed."""

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the event entity."""
        super().__init__(entry, frame_rt, "image", Capability.UPLOAD)
        self._attr_event_types = list(EVENT_TYPES.values())

    async def async_added_to_hass(self) -> None:
        """Follow the delivery queue."""
        await super().async_added_to_hass()
        self.async_on_remove(self.frame_rt.queue.async_add_listener(self._on_delivery))

    @callback
    def _on_delivery(self, delivery: Delivery) -> None:
        if (event_type := EVENT_TYPES.get(delivery.phase)) is None:
            return
        self._trigger_event(
            event_type,
            {
                "delivery_id": delivery.id,
                "image_id": delivery.image_id,
                "source": delivery.source,
                "error": delivery.error,
            },
        )
        self.async_write_ha_state()
