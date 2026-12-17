"""Select platform: album used by the rotation, and how the frame hangs."""

from __future__ import annotations

from typing import Any

from homeassistant.components.select import SelectEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
    async_update_rotation,
)
from .models import Capability
from .runtime import SIGNAL_CHANGED, async_notify_changed

ORIENTATIONS = ["portrait", "landscape"]


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the orientation of every frame and the album select of those that take uploads."""
    async_setup_frame_entities(
        entry, async_add_entities, lambda e, rt: [FrameOrientation(e, rt), RotationAlbum(e, rt)]
    )


def _album_options(albums: list[tuple[str, str]]) -> dict[str, str]:
    """Map one option label to each album id; repeated names get a number so none is lost."""
    counts: dict[str, int] = {}
    for name, _ in albums:
        counts[name] = counts.get(name, 0) + 1
    taken = {name for name in counts if counts[name] == 1}
    options: dict[str, str] = {}
    for name, aid in albums:
        label = name
        if counts[name] > 1:
            n = 1
            while f"{name} ({n})" in taken:
                n += 1
            label = f"{name} ({n})"
            taken.add(label)
        options[label] = aid
    return options


class FrameOrientation(ArtFrameEntity, SelectEntity):
    """Portrait or landscape, as the frame hangs; crops and uploads follow it."""

    _attr_entity_category = EntityCategory.CONFIG
    _attr_options = ORIENTATIONS

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the select."""
        super().__init__(entry, frame_rt, "orientation")

    async def async_added_to_hass(self) -> None:
        """Follow changes made in the panel too."""
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_CHANGED, self._on_changed))

    @callback
    def _on_changed(self, kind: str, _detail: dict[str, Any] | None) -> None:
        if kind == "frames":
            self.async_write_ha_state()

    @property
    def current_option(self) -> str:
        """Return the frame's orientation."""
        return self.frame_rt.frame.orientation

    async def async_select_option(self, option: str) -> None:
        """Store the orientation; the next upload uses the matching size."""
        if option not in ORIENTATIONS:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="invalid_mounting"
            )
        await self.runtime.async_update_frame(self.device_id, orientation=option)
        async_notify_changed(self.hass, "frames")


class RotationAlbum(ArtFrameEntity, SelectEntity):
    """Library album the rotation draws from."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the select."""
        super().__init__(entry, frame_rt, "rotation_album", Capability.UPLOAD)
        self._albums: dict[str, str] = {}  # option label -> album id
        self._attr_options = []

    async def async_added_to_hass(self) -> None:
        """Follow the scheduler and load the album names."""
        await super().async_added_to_hass()
        self.async_on_remove(self.runtime.scheduler.async_add_listener(self._handle_any))
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_CHANGED, self._on_changed))
        await self._refresh_albums()

    @callback
    def _on_changed(self, kind: str, _detail: dict[str, Any] | None = None) -> None:
        # The library tells the panel about every album change; the options follow it.
        if kind == "albums":
            self.hass.async_create_task(self._refresh_albums())

    async def _refresh_albums(self) -> None:
        albums = await self.runtime.library.albums()
        self._albums = _album_options([(a.name, a.id) for a in albums])
        self._attr_options = list(self._albums)
        if self.hass is not None and self.platform is not None:
            self.async_write_ha_state()

    @property
    def current_option(self) -> str | None:
        """Return the name of the rotation's album."""
        rotation = self.runtime.scheduler.rotation_for_frame(self.device_id)
        if rotation is None:
            return None
        if rotation.source != "albums":
            return None
        first = rotation.album_ids[0] if rotation.album_ids else rotation.album_id
        return next((n for n, i in self._albums.items() if i == first), None)

    async def async_select_option(self, option: str) -> None:
        """Point the rotation at the chosen album."""
        if option not in self._albums:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="unknown_album")
        album_id = self._albums[option]
        await async_update_rotation(
            self.runtime, self.device_id, album_id=album_id, album_ids=[album_id], source="albums"
        )
