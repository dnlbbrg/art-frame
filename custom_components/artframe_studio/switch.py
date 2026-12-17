"""Switch platform: automatic rotation on or off, sleep mode and pausing while nobody is home."""

from __future__ import annotations

import asyncio
from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .const import DOMAIN
from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    FrameRuntime,
    async_setup_frame_entities,
    async_update_rotation,
    rotation_needs_album,
)
from .models import Capability
from .models_schedule import SleepPlan
from .sleep import HOME, SleepManager, Target
from .sleep_labels import PlanLabel, plan_label

# A hold the switch (or the service) set; an away date is the panel's and stays when it turns off.
SWITCH_SOURCES = ("switch", "service")


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up the rotation and sleep switches of every frame, the home and the plan switches."""
    async_setup_frame_entities(
        entry,
        async_add_entities,
        lambda e, rt: [
            RotationSwitch(e, rt),
            FrameSleepSwitch(e, rt),
            FrameNobodyHomeSwitch(e, rt),
        ],
    )
    async_add_entities([HomeSleepSwitch(entry)])
    await _follow_plans(hass, entry, async_add_entities)


async def _follow_plans(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Give every sleep plan its switch, now and when plans come and go."""
    runtime = entry.runtime_data
    sleep = runtime.scheduler.sleep
    known: dict[str, PlanSwitch] = {}
    # A change that comes in while a name is looked up waits for it.
    lock = asyncio.Lock()

    async def sync() -> None:
        async with lock:
            plans = {p.id: p for p in sleep.plans()}
            labels = {plan_id: await plan_label(runtime, plan) for plan_id, plan in plans.items()}
            registry = er.async_get(hass)
            for plan_id in known.keys() - plans.keys():
                del known[plan_id]
                if entity_id := registry.async_get_entity_id(
                    "switch", DOMAIN, f"{entry.entry_id}_plan_{plan_id}"
                ):
                    registry.async_remove(entity_id)
            for plan_id, switch in known.items():
                switch.async_relabel(labels[plan_id])
            added = [PlanSwitch(entry, plans[i], labels[i]) for i in plans.keys() - known.keys()]
            known.update({switch.plan_id: switch for switch in added})
            if added:
                async_add_entities(added)

    @callback
    def changed() -> None:
        entry.async_create_task(hass, sync())

    await sync()
    entry.async_on_unload(sleep.async_add_listener(changed))


class _SleepSwitch(SwitchEntity):
    """What the sleep switches share: they follow the sleep manager and never need the cloud."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    target: Target
    sleep: SleepManager

    @property
    def available(self) -> bool:
        """Sleep is local, so the switch works while the cloud cannot be reached."""
        return True

    @property
    def is_on(self) -> bool:
        """Return True while a hold of this switch sits on exactly this target."""
        return any(
            (h.target_type, h.target_id) == self.target and h.source in SWITCH_SOURCES
            for h in self.sleep.holds()
        )

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Hold the target asleep until woken."""
        await self.sleep.add_hold(self.target, None, "switch")

    async def async_turn_off(self, **kwargs: Any) -> None:
        """End this switch's own hold only; an away date stays."""
        for source in SWITCH_SOURCES:
            await self.sleep.remove_holds(self.target, source)

    async def async_added_to_hass(self) -> None:
        """Follow the sleep manager."""
        await super().async_added_to_hass()
        self.async_on_remove(self.sleep.async_add_listener(self._write))

    @callback
    def _write(self) -> None:
        self.async_write_ha_state()


class FrameSleepSwitch(ArtFrameEntity, _SleepSwitch):
    """Ruhemodus of one frame: its own open hold, never the plan state."""

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the switch."""
        super().__init__(entry, frame_rt, "sleep", Capability.UPLOAD)
        self.target = ("frame", frame_rt.frame.device_id)
        self.sleep = entry.runtime_data.scheduler.sleep

    @property
    def available(self) -> bool:
        """Sleep is local, so the switch works while the cloud cannot be reached."""
        return True


class FrameNobodyHomeSwitch(ArtFrameEntity, SwitchEntity):
    """Pause this frame while nobody is home; the persons that count are the household's."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the switch."""
        super().__init__(entry, frame_rt, "nobody_home", Capability.UPLOAD)
        self._attr_unique_id = f"{entry.entry_id}_{frame_rt.frame.device_id}_nobody_home"
        self.sleep = entry.runtime_data.scheduler.sleep

    @property
    def available(self) -> bool:
        """The choice is local, so the switch works while the cloud cannot be reached."""
        return True

    @property
    def is_on(self) -> bool:
        """Return True while this frame pauses when nobody is home."""
        return self.device_id in self.sleep.nobody_home()[0]

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Pause this frame whenever nobody is home."""
        await self.sleep.set_nobody_home([*self.sleep.nobody_home()[0], self.device_id])

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Let this frame run while nobody is home."""
        await self.sleep.set_nobody_home(
            [d for d in self.sleep.nobody_home()[0] if d != self.device_id]
        )

    async def async_added_to_hass(self) -> None:
        """Follow the sleep manager."""
        await super().async_added_to_hass()
        self.async_on_remove(self.sleep.async_add_listener(self._handle_any))


class _ServiceSwitch(_SleepSwitch):
    """A sleep switch on the integration's service device."""

    def __init__(self, entry: ArtFrameConfigEntry, key: str, unique_id: str) -> None:
        """Set identity and the service device."""
        self.sleep = entry.runtime_data.scheduler.sleep
        self._attr_translation_key = key
        self._attr_unique_id = unique_id
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, entry.entry_id)})


class HomeSleepSwitch(_ServiceSwitch):
    """Ruhemodus of the whole home."""

    target = HOME

    def __init__(self, entry: ArtFrameConfigEntry) -> None:
        """Initialize the switch."""
        super().__init__(entry, "sleep_home", f"{entry.entry_id}_sleep")


class PlanSwitch(_ServiceSwitch):
    """Turns a sleep plan on or off, like the plan's switch in the panel."""

    def __init__(self, entry: ArtFrameConfigEntry, plan: SleepPlan, label: PlanLabel) -> None:
        """Initialize the switch."""
        super().__init__(entry, label[0], f"{entry.entry_id}_plan_{plan.id}")
        self.plan_id = plan.id
        self._attr_translation_placeholders = label[1]

    @callback
    def async_relabel(self, label: PlanLabel) -> None:
        """Take a new name when the plan was renamed; the entity id and unique id stay."""
        key, placeholders = label
        if (key, placeholders) == (self._attr_translation_key, self._attr_translation_placeholders):
            return
        self._attr_translation_key = key
        self._attr_translation_placeholders = placeholders
        # Setting the attributes clears their own cache only, not the name built from them.
        for cached in ("name", "_name_translation_key"):
            self.__dict__.pop(cached, None)
        if self.hass is not None:
            self.async_write_ha_state()

    @property
    def is_on(self) -> bool:
        """Return True while the plan is enabled."""
        return any(p.id == self.plan_id and p.enabled for p in self.sleep.plans())

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Enable the plan."""
        await self.sleep.set_plan_enabled(self.plan_id, True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Disable the plan."""
        await self.sleep.set_plan_enabled(self.plan_id, False)


class RotationSwitch(ArtFrameEntity, SwitchEntity):
    """Enables the scheduled rotation of the frame."""

    def __init__(self, entry: ArtFrameConfigEntry, frame_rt: FrameRuntime) -> None:
        """Initialize the switch."""
        super().__init__(entry, frame_rt, "rotation", Capability.UPLOAD)

    async def async_added_to_hass(self) -> None:
        """Follow the scheduler too."""
        await super().async_added_to_hass()
        self.async_on_remove(self.runtime.scheduler.async_add_listener(self._handle_any))

    @property
    def is_on(self) -> bool:
        """Return True while a rotation is enabled."""
        rotation = self.runtime.scheduler.rotation_for_frame(self.device_id)
        return bool(rotation and rotation.runs)

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Enable the rotation; it needs an album first."""
        rotation = self.runtime.scheduler.rotation_for_frame(self.device_id)
        if rotation is None or (rotation.source == "albums" and not rotation.album_id):
            raise rotation_needs_album()
        await async_update_rotation(self.runtime, self.device_id, enabled=True, mode="rotate")

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Disable the rotation, keeping its settings."""
        rotation = self.runtime.scheduler.rotation_for_frame(self.device_id)
        if rotation is not None:
            await self.runtime.scheduler.set_enabled(rotation.id, False)
