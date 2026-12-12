"""Shared base entity and platform setup helpers."""

from __future__ import annotations

from collections.abc import Callable, Iterable
import dataclasses
from typing import Any, Final

from homeassistant.const import Platform
from homeassistant.core import callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .models import Capability, FrameStatus, Rotation, Support
from .runtime import ArtFrameConfigEntry, ArtFrameRuntime, FrameHandle

PLATFORMS: Final = [
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
    Platform.EVENT,
    Platform.IMAGE,
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
]

MANUFACTURER: Final = "SwitchBot"
DEFAULT_INTERVAL_MINUTES: Final = 60

# Platforms type their constructors with this name.
type FrameRuntime = FrameHandle

__all__ = [
    "PLATFORMS",
    "ArtFrameConfigEntry",
    "ArtFrameEntity",
    "ArtFrameHubEntity",
    "FrameRuntime",
    "async_setup_frame_entities",
    "async_update_rotation",
]


class ArtFrameEntity(Entity):
    """Base for every entity of one frame."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(
        self,
        entry: ArtFrameConfigEntry,
        frame_rt: FrameRuntime,
        key: str,
        capability: Capability | None = None,
        *,
        enabled_by_default: bool = True,
    ) -> None:
        """Set identity and device from the frame."""
        frame = frame_rt.frame
        self.entry = entry
        self.runtime = entry.runtime_data
        self.frame_rt = frame_rt
        self.device_id = frame.device_id
        self.coordinator = frame_rt.coordinator
        self.support = (
            frame.capabilities.get(capability, Support.UNSUPPORTED)
            if capability
            else (Support.SUPPORTED)
        )
        self._attr_translation_key = key
        self._attr_unique_id = f"{frame.device_id}_{key}"
        # UNVERIFIED capabilities exist but stay off until the owner enables them.
        self._attr_entity_registry_enabled_default = (
            enabled_by_default and self.support is Support.SUPPORTED
        )

    @property
    def device_info(self) -> DeviceInfo:
        """Describe the frame as a device behind the hub device."""
        frame = self.frame_rt.frame
        hub = dr.async_get(self.hass).async_get_device_by_identifier(
            (DOMAIN, self.entry.entry_id), self.entry.entry_id
        )
        # None until the first status poll worked (a frame unreachable at startup).
        status: FrameStatus | None = self.coordinator.data
        return DeviceInfo(
            identifiers={(DOMAIN, frame.device_id)},
            name=frame.name,
            manufacturer=MANUFACTURER,
            model=frame.model,
            sw_version=(status.firmware if status else None) or frame.firmware,
            via_device_id=hub.id if hub else None,
        )

    @property
    def status(self) -> FrameStatus:
        """Return the latest status observation."""
        return self.coordinator.data

    @property
    def available(self) -> bool:
        """Return False while the cloud cannot be reached; the entity is kept."""
        return self.coordinator.last_update_success and self.coordinator.data is not None

    async def async_update(self) -> None:
        """Read the frame status now (homeassistant.update_entity); the limiter guards it."""
        await self.coordinator.async_request_refresh()

    async def async_added_to_hass(self) -> None:
        """Follow the frame coordinator."""
        await super().async_added_to_hass()
        self.async_on_remove(self.coordinator.async_add_listener(self._handle_update))

    @callback
    def _handle_update(self) -> None:
        """Write state after a coordinator refresh."""
        self.async_write_ha_state()

    @callback
    def _handle_any(self, *_: object) -> None:
        """Write state after a queue or scheduler change."""
        self.async_write_ha_state()


class ArtFrameHubEntity(Entity):
    """Base for an entity of the integration's service device.

    These entities read only state the integration already keeps (limiter, library, the
    frame coordinators): they never make a request of their own and never poll.
    """

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, entry: ArtFrameConfigEntry, key: str) -> None:
        """Set identity and the service device."""
        self.entry = entry
        self.runtime = entry.runtime_data
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})

    @callback
    def _handle_any(self, *_: object) -> None:
        """Write state after a change of what the entity reads."""
        self.async_write_ha_state()


@callback
def async_setup_frame_entities(
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
    factory: Callable[[ArtFrameConfigEntry, FrameRuntime], Iterable[ArtFrameEntity]],
) -> None:
    """Add the entities of every frame, now and for frames found later.

    The factory may build every entity of the platform; those whose capability is
    UNSUPPORTED are dropped here, UNVERIFIED ones are added disabled.
    """

    def _add(frame_rt: FrameRuntime) -> None:
        async_add_entities(
            [e for e in factory(entry, frame_rt) if e.support is not Support.UNSUPPORTED]
        )

    for frame_rt in entry.runtime_data.handles():
        _add(frame_rt)
    entry.async_on_unload(entry.runtime_data.async_add_frame_listener(_add))


async def async_update_rotation(
    runtime: ArtFrameRuntime, device_id: str, **changes: Any
) -> Rotation:
    """Change the frame's rotation, creating a disabled one when none exists yet."""
    rotation = runtime.scheduler.rotation_for_frame(device_id) or Rotation(
        id=f"frame_{device_id}",
        target_type="frame",
        target_id=device_id,
        album_id="",
        album_ids=[],
        interval_minutes=DEFAULT_INTERVAL_MINUTES,
        windows=[],
        order="shuffle",
        enabled=False,
    )
    return await runtime.scheduler.upsert(dataclasses.replace(rotation, **changes))


def rotation_needs_album() -> ServiceValidationError:
    """Return the error raised when a rotation is enabled without an album."""
    return ServiceValidationError(translation_domain=DOMAIN, translation_key="rotation_needs_album")
