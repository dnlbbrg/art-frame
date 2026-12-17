"""Sensor platform: battery, album, last change, delivery state, firmware, data age.

The service device has the request budget (calls today, budget state) and the library count.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
import math
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.util import dt as dt_util

from .battery_model import Estimate, Status
from .entity import (
    ArtFrameConfigEntry,
    ArtFrameEntity,
    ArtFrameHubEntity,
    FrameRuntime,
    async_setup_frame_entities,
)
from .models import Capability, Delivery, DeliveryPhase
from .runtime import SIGNAL_CHANGED

# The limiter's budget states, in rising order of concern. "blocked" is a refusal by SwitchBot.
BUDGET_STATES = ["ok", "warning", "exhausted", "blocked"]

type Value = str | int | float | datetime | None


@dataclass(frozen=True, kw_only=True)
class ArtFrameSensorDescription(SensorEntityDescription):
    """Sensor description with its capability and value function."""

    capability: Capability | None = None
    value_fn: Callable[[ArtFrameSensor], Value]


def _delivery(sensor: ArtFrameSensor) -> Delivery | None:
    queue = sensor.frame_rt.queue
    if current := queue.current():
        return current
    history = queue.history()
    return max(history, key=lambda d: d.updated_at) if history else None


def _delivery_state(sensor: ArtFrameSensor) -> Value:
    delivery = _delivery(sensor)
    return delivery.phase.value if delivery else None


def _last_change(sensor: ArtFrameSensor) -> Value:
    reported = sensor.status.reported
    return reported.shown_since if reported else None


def _data_age(sensor: ArtFrameSensor) -> Value:
    return max(0, round((dt_util.utcnow() - sensor.status.observed_at).total_seconds()))


def _runtime_days(sensor: ArtFrameSensor) -> Value:
    """Return the cautious end in whole days, None while there is no forecast to hold."""
    est = sensor.runtime_estimate()
    if est is None or est.status not in (Status.ESTIMATE, Status.LOWER_BOUND, Status.STALE):
        return None
    return None if est.days_low is None else math.floor(est.days_low)


def _runtime_attributes(est: Estimate) -> dict[str, Any]:
    return {
        "status": est.status.value,
        "reason": est.reason.value if est.reason else None,
        "runtime_days": None if est.days is None else round(est.days),
        "runtime_high_days": None if est.days_high is None else round(est.days_high),
        "capped": est.capped or est.capped_low,
        "window_days": round(est.window_days, 1),
        "drop_points": est.drop_points,
        "step": est.step,
        "charged_at": est.last_charge.isoformat() if est.last_charge else None,
        "refreshes_per_day": (
            None if est.refreshes_per_day is None else round(est.refreshes_per_day, 1)
        ),
        "method": est.method,
    }


def _album_count(sensor: ArtFrameSensor) -> Value:
    album = sensor.coordinator.album
    return None if album is None else len(album)


DESCRIPTIONS: tuple[ArtFrameSensorDescription, ...] = (
    ArtFrameSensorDescription(
        key="battery",
        capability=Capability.BATTERY,
        device_class=SensorDeviceClass.BATTERY,
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s: s.status.battery,
    ),
    ArtFrameSensorDescription(
        key="battery_runtime",
        capability=Capability.BATTERY,
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.DAYS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        value_fn=_runtime_days,
    ),
    ArtFrameSensorDescription(
        key="album_count",
        capability=Capability.ALBUM_LIST,
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=_album_count,
    ),
    ArtFrameSensorDescription(
        key="last_change",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=_last_change,
    ),
    ArtFrameSensorDescription(
        key="delivery_state",
        capability=Capability.UPLOAD,
        device_class=SensorDeviceClass.ENUM,
        options=[phase.value for phase in DeliveryPhase],
        value_fn=_delivery_state,
    ),
    ArtFrameSensorDescription(
        key="firmware",
        capability=Capability.FIRMWARE,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda s: s.status.firmware or s.frame_rt.frame.firmware,
    ),
    ArtFrameSensorDescription(
        key="display_mode",
        capability=Capability.DISPLAY_MODE,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda s: s.status.display_mode,
    ),
    ArtFrameSensorDescription(
        key="data_age",
        entity_category=EntityCategory.DIAGNOSTIC,
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.SECONDS,
        entity_registry_enabled_default=False,
        value_fn=_data_age,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ArtFrameConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Set up every sensor the frame's capabilities allow, and those of the service device."""
    async_setup_frame_entities(
        entry, async_add_entities, lambda e, rt: [ArtFrameSensor(e, rt, d) for d in DESCRIPTIONS]
    )
    async_add_entities([ApiCallsSensor(entry), BudgetSensor(entry), LibraryImagesSensor(entry)])


class ArtFrameSensor(ArtFrameEntity, SensorEntity):
    """A sensor described by an ArtFrameSensorDescription."""

    entity_description: ArtFrameSensorDescription
    # Only the forecast's headline numbers are worth the recorder's space.
    _unrecorded_attributes = frozenset(
        {
            "reason",
            "window_days",
            "drop_points",
            "step",
            "charged_at",
            "refreshes_per_day",
            "method",
        }
    )

    def __init__(
        self,
        entry: ArtFrameConfigEntry,
        frame_rt: FrameRuntime,
        description: ArtFrameSensorDescription,
    ) -> None:
        """Initialize the sensor."""
        super().__init__(
            entry,
            frame_rt,
            description.key,
            description.capability,
            enabled_by_default=description.entity_registry_enabled_default,
        )
        self.entity_description = description

    async def async_added_to_hass(self) -> None:
        """Follow the queue; tick the data age while it is enabled."""
        await super().async_added_to_hass()
        key = self.entity_description.key
        if key == "delivery_state":
            self.async_on_remove(self.frame_rt.queue.async_add_listener(self._handle_any))
            self.async_on_remove(self.frame_rt.queue.async_add_loaded_listener(self._handle_any))
        if key == "data_age":
            self.async_on_remove(
                async_track_time_interval(self.hass, self._tick, timedelta(seconds=60))
            )
        if key == "battery_runtime":
            # The cautious end counts down without a poll.
            self.async_on_remove(async_track_time_change(self.hass, self._tick, minute=7, second=0))

    @callback
    def _tick(self, _now: datetime) -> None:
        self.async_write_ha_state()

    @property
    def native_value(self) -> Value:
        """Return the sensor value."""
        return self.entity_description.value_fn(self)

    def runtime_estimate(self) -> Estimate | None:
        """Return the battery forecast at the rate the scheduler runs."""
        return self.runtime.battery_estimate(self.device_id)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Describe the latest delivery, or the battery forecast on its sensor."""
        if self.entity_description.key == "battery_runtime":
            est = self.runtime_estimate()
            return None if est is None else _runtime_attributes(est)
        if self.entity_description.key != "delivery_state":
            return None
        delivery = _delivery(self)
        if delivery is None:
            return None
        return {
            "delivery_id": delivery.id,
            "image_id": delivery.image_id,
            "source": delivery.source,
            "error": delivery.error,
        }


class _UsageSensor(ArtFrameHubEntity, SensorEntity):
    """Follows the request limiter's usage snapshot; reading it costs no request."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, entry: ArtFrameConfigEntry, key: str) -> None:
        """Initialize the sensor with the current snapshot."""
        super().__init__(entry, key)
        self._snapshot: dict[str, Any] = self.runtime.limiter.usage_snapshot()

    async def async_added_to_hass(self) -> None:
        """Follow the limiter, and roll the day at midnight when no call does it."""
        await super().async_added_to_hass()
        self.async_on_remove(self.runtime.limiter.async_add_listener(self._on_usage))
        self.async_on_remove(
            async_track_time_change(self.hass, self._midnight, hour=0, minute=0, second=0)
        )

    @callback
    def _on_usage(self, snapshot: dict[str, Any]) -> None:
        self._snapshot = snapshot
        self.async_write_ha_state()

    @callback
    def _midnight(self, _now: datetime) -> None:
        self._on_usage(self.runtime.limiter.usage_snapshot())


class ApiCallsSensor(_UsageSensor):
    """OpenAPI calls counted today against the daily share; starts at 0 every local midnight."""

    _attr_state_class = SensorStateClass.TOTAL_INCREASING

    def __init__(self, entry: ArtFrameConfigEntry) -> None:
        """Initialize the sensor."""
        super().__init__(entry, "api_calls")

    @property
    def native_value(self) -> int:
        """Return the calls counted today."""
        return int(self._snapshot["used"])

    @property
    def extra_state_attributes(self) -> dict[str, int]:
        """Split today's calls like the budget instrument of the panel."""
        by_kind = self._snapshot.get("by_kind") or {}
        attributes = {
            "status_reads": int(by_kind.get("status", 0)),
            "commands": int(by_kind.get("command", 0)),
            "confirmations": int(by_kind.get("confirm", 0)),
        }
        # App calls have their own limit and only exist with an app account.
        if self.runtime.app is not None:
            attributes["app_calls"] = int(self._snapshot.get("app_calls") or 0)
        return attributes


class BudgetSensor(_UsageSensor):
    """State of today's request budget: within, running low, used up, blocked by SwitchBot."""

    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = BUDGET_STATES

    def __init__(self, entry: ArtFrameConfigEntry) -> None:
        """Initialize the sensor."""
        super().__init__(entry, "api_budget")

    @property
    def native_value(self) -> str:
        """Return ok, warning, exhausted or blocked."""
        return str(self._snapshot["state"])

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Give the numbers behind the state; the day starts over at local midnight."""
        share = int(self._snapshot["share"])
        used = int(self._snapshot["used"])
        return {
            "used": used,
            "daily_share": share,
            "remaining": max(0, share - used),
        }


class LibraryImagesSensor(ArtFrameHubEntity, SensorEntity):
    """Images in the library, the trash not counted."""

    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, entry: ArtFrameConfigEntry) -> None:
        """Initialize the sensor."""
        super().__init__(entry, "library_images")

    async def async_added_to_hass(self) -> None:
        """Follow the library changes the panel is told about."""
        await super().async_added_to_hass()
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_CHANGED, self._on_changed))

    @callback
    def _on_changed(self, kind: str, _detail: object = None) -> None:
        if kind == "images":
            self.async_write_ha_state()

    @property
    def native_value(self) -> int:
        """Return the images outside the trash."""
        return self.runtime.library.count()
