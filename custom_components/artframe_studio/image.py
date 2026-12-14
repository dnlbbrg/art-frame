"""Image platform: the picture a frame currently shows."""

from __future__ import annotations

from typing import Any

from homeassistant.components.image import ImageEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .capabilities import reported_may_lag
from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
)
from .imaging import cached_upright


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the current image of every frame."""
    async_setup_frame_entities(entry, async_add_entities, lambda e, rt: [CurrentImage(hass, e, rt)])


class CurrentImage(ArtFrameEntity, ImageEntity):
    """Bytes of the image the vendor cloud reports for the frame.

    The state is when the reported image changed (or was first seen), not every poll.
    """

    def __init__(
        self, hass: HomeAssistant, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime
    ) -> None:
        """Initialize the image entity."""
        ArtFrameEntity.__init__(self, entry, frame_rt, "current")
        ImageEntity.__init__(self, hass)
        self._key: str | None = None
        self._sync_picture()

    def _sync_picture(self) -> None:
        # No status yet while the first poll failed (a frame unreachable at startup).
        status = self.coordinator.data
        reported = status.reported if status else None
        key = reported.object_key if reported else None
        if key != self._key:
            self._key = key
            self._attr_image_last_updated = (
                (reported.shown_since or reported.observed_at) if reported else None
            )
            self.async_update_token()

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Say whether the frame may show something else than the cloud reports."""
        status = self.coordinator.data
        return {
            "reported_may_lag": reported_may_lag(
                self.frame_rt.frame.generation, status.display_mode if status else None
            )
        }

    async def async_image(self) -> bytes | None:
        """Return the cached picture turned upright, never the expiring vendor URL."""
        return await cached_upright(self.hass, self.coordinator, self.frame_rt.frame.mounting)

    @callback
    def _handle_update(self) -> None:
        self._sync_picture()
        self.async_write_ha_state()
