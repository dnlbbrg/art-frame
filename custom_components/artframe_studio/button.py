"""Button platform: hardware next and previous, and turning a frame upside down."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .api.errors import ApiError
from .const import DOMAIN
from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
)
from .models import Capability
from .runtime import async_notify_changed


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up next and previous for every frame that supports them, and flip for all."""
    async_setup_frame_entities(
        entry,
        async_add_entities,
        lambda e, rt: [
            FrameButton(e, rt, "next"),
            FrameButton(e, rt, "previous"),
            FlipButton(e, rt),
        ],
    )


class FrameButton(ArtFrameEntity, ButtonEntity):
    """Switch the frame to its next or previous stored image."""

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime, key: str) -> None:
        """Initialize the button."""
        super().__init__(entry, frame_rt, key, Capability.NEXT_PREVIOUS)
        self._key = key

    async def async_press(self) -> None:
        """Send the command and refresh the status soon after."""
        command = getattr(self.runtime.openapi, self._key)
        try:
            await command(self.device_id)
        except ApiError as err:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="command_failed",
                translation_placeholders={"error": str(err)},
            ) from err
        await self.coordinator.async_request_refresh()


class FlipButton(ArtFrameEntity, ButtonEntity):
    """Turn the frame's mounting by 180 degrees, for a frame that hangs the other way up.

    Switching portrait and landscape picks a default hang (270 for landscape); the cloud
    cannot tell which way a frame really hangs, so this corrects it in one press.
    """

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the button."""
        super().__init__(entry, frame_rt, "flip")

    async def async_press(self) -> None:
        """Store the mounting plus 180 degrees; previews and uploads follow it."""
        mounting = (self.frame_rt.frame.mounting + 180) % 360
        await self.runtime.async_update_frame(self.device_id, mounting=mounting)
        async_notify_changed(self.hass, "frames")
