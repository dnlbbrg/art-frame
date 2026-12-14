"""Entities: capability gating, states, availability and commands."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime, timedelta
import logging
from typing import Any
from unittest.mock import AsyncMock, patch

from freezegun.api import FrozenDateTimeFactory
from homeassistant.components.image import async_get_image
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError, ServiceValidationError
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.helpers.translation import async_get_translations
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.setup import async_setup_component
import pytest
from pytest_homeassistant.common import (
    MockConfigEntry,
    async_fire_time_changed,
)
from syrupy.assertion import SnapshotAssertion

from custom_components.artframe_studio.api.errors import ApiBudgetError, ApiCommandError
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.battery_runtime import Estimate
from custom_components.artframe_studio.capabilities import capabilities_for, generation_for
from custom_components.artframe_studio.const import DOMAIN
from custom_components.artframe_studio.entity import PLATFORMS
from custom_components.artframe_studio.imaging import upright
from custom_components.artframe_studio.models import (
    Album,
    AlbumEntry,
    Delivery,
    DeliveryPhase,
    FrameInfo,
    FrameStatus,
    ReportedImage,
    Rotation,
)
from custom_components.artframe_studio.runtime import SIGNAL_CHANGED
from tests.fakes import pattern
from tests.sleep_support import make_sleep

NOW = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)


def make_frame(device_id: str, name: str, model: str, app: bool = True) -> FrameInfo:
    keys = {"battery", "version", "onlineStatus"}
    return FrameInfo(
        device_id=device_id,
        name=name,
        model=model,
        generation=generation_for(model),
        firmware="1.2.3",
        capabilities=capabilities_for(model, "1.2.3", keys, app),
    )


def make_status(device_id: str, display_mode: int | None) -> FrameStatus:
    return FrameStatus(
        device_id=device_id,
        online=True,
        battery=77,
        display_mode=display_mode,
        firmware="1.2.3",
        reported=ReportedImage("img/a.jpg", "https://x/img/a.jpg?sig=1", NOW, shown_since=NOW),
        observed_at=NOW,
    )


class FakeCoordinator(DataUpdateCoordinator[FrameStatus]):
    def __init__(self, hass: HomeAssistant, entry: MockConfigEntry, status: FrameStatus) -> None:
        super().__init__(hass, logging.getLogger(__name__), config_entry=entry, name="fake")
        self.data = status
        self.cached: bytes | None = b"\xff\xd8jpeg"
        self.album: list[AlbumEntry] | None = []
        self.refreshes = 0

    async def async_request_refresh(self) -> None:
        self.refreshes += 1


class FakeQueue:
    def __init__(self) -> None:
        self._current: Delivery | None = None
        self._history: list[Delivery] = []
        self._listeners: list[Callable[[Delivery], None]] = []

    def current(self) -> Delivery | None:
        return self._current

    def history(self) -> list[Delivery]:
        return self._history

    def async_add_listener(self, listener: Callable[[Delivery], None]) -> Callable[[], None]:
        self._listeners.append(listener)
        return lambda: self._listeners.remove(listener)

    def emit(self, delivery: Delivery) -> None:
        for listener in list(self._listeners):
            listener(delivery)


class NoPlaces:
    async def list(self) -> list[Any]:
        return []


class FakeScheduler:
    sleep: Any

    def __init__(self) -> None:
        self.rotations: dict[str, Rotation] = {}
        self.listeners: list[Callable[[], None]] = []

    def rotation_for_frame(self, device_id: str) -> Rotation | None:
        return next((r for r in self.rotations.values() if r.target_id == device_id), None)

    async def upsert(self, rotation: Rotation) -> Rotation:
        self.rotations[rotation.id] = rotation
        for listener in list(self.listeners):
            listener()
        return rotation

    async def set_enabled(self, rotation_id: str, enabled: bool) -> None:
        old = self.rotations[rotation_id]
        await self.upsert(Rotation.from_dict({**old.to_dict(), "enabled": enabled}))

    def async_add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        self.listeners.append(listener)
        return lambda: self.listeners.remove(listener)


class FakeLibrary:
    def __init__(self) -> None:
        self.images = 0

    def count(self) -> int:
        return self.images

    async def albums(self) -> list[Album]:
        return [Album("a1", "Summer", None, [], NOW), Album("a2", "Winter", None, [], NOW)]


class FakeOpenApi:
    def __init__(self) -> None:
        self.calls: list[tuple[str, str]] = []
        self.error: Exception | None = None

    async def next(self, device_id: str) -> None:
        if self.error:
            raise self.error
        self.calls.append(("next", device_id))

    async def previous(self, device_id: str) -> None:
        self.calls.append(("previous", device_id))


@dataclass
class FakeFrameRuntime:
    frame: FrameInfo
    coordinator: FakeCoordinator
    queue: FakeQueue


@dataclass
class FakeRuntime:
    limiter: RequestLimiter
    frames: dict[str, FakeFrameRuntime] = field(default_factory=dict)
    openapi: FakeOpenApi = field(default_factory=FakeOpenApi)
    scheduler: FakeScheduler = field(default_factory=FakeScheduler)
    library: FakeLibrary = field(default_factory=FakeLibrary)
    frame_listeners: list[Callable[[Any], None]] = field(default_factory=list)
    estimates: dict[str, Estimate] = field(default_factory=dict)
    app: Any = None
    app_connection: str = "none"

    def battery_estimate(self, device_id: str, *, planned: bool = True) -> Estimate | None:
        return self.estimates.get(device_id)

    def async_add_frame_listener(self, listener: Callable[[Any], None]) -> Callable[[], None]:
        self.frame_listeners.append(listener)
        return lambda: self.frame_listeners.remove(listener)

    async def async_shutdown(self) -> None:
        """Mirror ArtFrameRuntime.async_shutdown: the fakes own no workers."""

    def handles(self) -> list[FakeFrameRuntime]:
        """Mirror ArtFrameRuntime.handles: one frame, coordinator and queue per frame."""
        return list(self.frames.values())

    async def async_update_frame(self, device_id: str, **fields: Any) -> FrameInfo:
        from custom_components.artframe_studio.models import mounting_for  # noqa: PLC0415

        handle = self.frames[device_id]
        if orientation := fields.pop("orientation", None):
            fields["mounting"] = mounting_for(orientation, handle.frame.mounting)
        handle.frame = replace(handle.frame, **fields)
        return handle.frame


@pytest.fixture(autouse=True)
def no_sidebar_panel() -> Any:
    """The sidebar panel needs the frontend package, which is not installed here."""
    with (
        patch(
            "custom_components.artframe_studio.panel.panel_custom.async_register_panel",
            new_callable=AsyncMock,
        ),
        patch("custom_components.artframe_studio.panel.frontend.add_extra_js_url"),
    ):
        yield


GEN1 = make_frame("AA0000000001", "Hall", "AI Art Frame", app=False)
GEN2 = make_frame("AA0000000002", "Living room", "AI Art Frame 2")
UNKNOWN = make_frame("AA0000000003", "Mystery", "AI Art Frame 9", app=False)


async def forward(hass: HomeAssistant, entry: MockConfigEntry, runtime: FakeRuntime) -> None:
    """Load the platforms the way the real setup does (no config flow needed)."""
    # The integration itself counts as set up, so forwarding does not trigger a second entry setup.
    hass.config.components.add(DOMAIN)
    entry.mock_state(hass, ConfigEntryState.LOADED)
    entry.runtime_data = runtime
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    await hass.async_block_till_done()


async def setup_entry(
    hass: HomeAssistant, frames: list[FrameInfo], app_connection: str = "none"
) -> tuple[MockConfigEntry, FakeRuntime]:
    # The manifest dependencies are not under test and the frontend package is not installed.
    hass.config.components.update({"frontend", "panel_custom", "media_source", "websocket_api"})
    assert await async_setup_component(hass, "http", {})
    entry = MockConfigEntry(domain=DOMAIN, data={}, entry_id="hub")
    entry.add_to_hass(hass)
    dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={(DOMAIN, entry.entry_id)}, name="Hub"
    )
    runtime = FakeRuntime(RequestLimiter(hass, 1000, reserve=0), app_connection=app_connection)
    runtime.scheduler.sleep = make_sleep(
        hass,
        Store(hass, 1, "artframe_studio.entities_rotations"),
        NoPlaces(),
        lambda: runtime.frames,
    )
    for frame in frames:
        status = make_status(frame.device_id, 1 if frame.generation == 2 else None)
        runtime.frames[frame.device_id] = FakeFrameRuntime(
            frame, FakeCoordinator(hass, entry, status), FakeQueue()
        )

    await forward(hass, entry, runtime)
    return entry, runtime


def ids(hass: HomeAssistant, device_id: str, disabled: bool = False) -> set[str]:
    """Return unique ids of a frame's entities (enabled ones, or the disabled ones)."""
    reg = er.async_get(hass)
    return {
        e.unique_id.removeprefix(f"{device_id}_")
        for e in reg.entities.values()
        if e.unique_id.startswith(device_id) and bool(e.disabled_by) is disabled
    }


async def test_entities_snapshot_gen1_gen2(
    hass: HomeAssistant, snapshot: SnapshotAssertion
) -> None:
    await setup_entry(hass, [GEN1, GEN2])

    gen1 = ids(hass, GEN1.device_id)
    gen2 = ids(hass, GEN2.device_id)
    assert "display_mode" not in gen1 | ids(hass, GEN1.device_id, True)
    assert "display_mode" in gen2
    assert {"album_count"} <= gen2 and "album_count" not in gen1
    assert gen1 == {
        "current", "battery", "battery_runtime", "last_change", "delivery_state", "firmware",
        "online",
        "next", "previous", "rotation", "rotation_album", "rotation_interval", "image",
        "orientation", "flip", "sleep", "asleep",
    }  # fmt: skip
    assert ids(hass, GEN1.device_id, True) == {"data_age"}

    reg = er.async_get(hass)
    assert sorted(
        (e.entity_id, e.unique_id, e.translation_key, str(e.entity_category), e.device_class)
        for e in reg.entities.values()
    ) == snapshot(name="registry")
    # The image access token is random per run.
    assert sorted(
        (
            st.entity_id,
            st.state,
            {k: v for k, v in st.attributes.items() if k not in ("access_token", "entity_picture")},
        )
        for st in hass.states.async_all()
    ) == snapshot(name="states")

    devices = dr.async_get(hass)
    device = devices.async_get_device_by_identifier((DOMAIN, GEN2.device_id), "hub")
    hub = devices.async_get_device_by_identifier((DOMAIN, "hub"), "hub")
    assert device is not None and hub is not None
    assert device.via_device_id == hub.id


async def test_unknown_model_entities(hass: HomeAssistant) -> None:
    await setup_entry(hass, [UNKNOWN])
    enabled = ids(hass, UNKNOWN.device_id)
    disabled = ids(hass, UNKNOWN.device_id, True)
    # Upload and next/previous are only unverified: present but off by default.
    assert {"next", "previous", "rotation", "delivery_state", "image"} <= disabled
    assert "display_mode" not in enabled | disabled
    assert "album_count" not in enabled | disabled
    # Read-only features come from the status keys.
    assert {"battery", "firmware", "online", "current"} <= enabled


async def test_unavailable_on_transient_error_not_removed(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    reg = er.async_get(hass)
    before = {e.entity_id for e in reg.entities.values()}
    coordinator = runtime.frames[GEN2.device_id].coordinator

    coordinator.last_update_success = False
    coordinator.async_update_listeners()
    await hass.async_block_till_done()
    assert hass.states.get("sensor.living_room_battery").state == "unavailable"  # type: ignore[union-attr]
    assert hass.states.get("binary_sensor.living_room_online").state == "unavailable"  # type: ignore[union-attr]
    assert {e.entity_id for e in reg.entities.values()} == before

    coordinator.last_update_success = True
    coordinator.async_update_listeners()
    await hass.async_block_till_done()
    assert hass.states.get("sensor.living_room_battery").state == "77"  # type: ignore[union-attr]


async def test_image_serves_cached_bytes(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    entity = next(
        e for e in er.async_get(hass).entities.values() if e.unique_id.endswith("_current")
    )
    state = hass.states.get(entity.entity_id)
    assert state is not None and state.state == NOW.isoformat()
    image = await async_get_image(hass, entity.entity_id)
    assert image.content == b"\xff\xd8jpeg"


@pytest.mark.parametrize("mounting", [90, 180, 270])
async def test_image_serves_the_picture_upright(hass: HomeAssistant, mounting: int) -> None:
    """The cloud buffer is turned by the mounting: the entity serves it as people see it."""
    frame = replace(GEN2, mounting=mounting)
    _, runtime = await setup_entry(hass, [frame])
    buffer = pattern(5, (600, 800))
    runtime.frames[frame.device_id].coordinator.cached = buffer
    entity = next(
        e for e in er.async_get(hass).entities.values() if e.unique_id.endswith("_current")
    )
    image = await async_get_image(hass, entity.entity_id)
    assert image.content == upright(buffer, mounting)
    assert image.content != buffer


async def test_delivery_sensor_and_event(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    queue = runtime.frames[GEN2.device_id].queue
    sensor = "sensor.living_room_delivery"
    assert hass.states.get(sensor).state == "unknown"  # type: ignore[union-attr]

    delivery = Delivery(
        "d1", GEN2.device_id, "img1", "k", 10, DeliveryPhase.UPLOADING, NOW, NOW, "manual"
    )
    queue._current = delivery
    queue.emit(delivery)
    await hass.async_block_till_done()
    assert hass.states.get(sensor).state == "uploading"  # type: ignore[union-attr]
    assert hass.states.get("event.living_room_image").state == "unknown"  # type: ignore[union-attr]

    done = Delivery.from_dict({**delivery.to_dict(), "phase": "shown"})
    queue._current = None
    queue._history = [done]
    queue.emit(done)
    await hass.async_block_till_done()
    assert hass.states.get(sensor).state == "shown"  # type: ignore[union-attr]
    event = hass.states.get("event.living_room_image")
    assert event is not None and event.attributes["event_type"] == "shown"
    assert event.attributes["delivery_id"] == "d1"


async def test_buttons_call_api_and_wrap_errors(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    await hass.services.async_call(
        "button", "press", {"entity_id": "button.living_room_next_image"}, blocking=True
    )
    assert runtime.openapi.calls == [("next", GEN2.device_id)]
    assert runtime.frames[GEN2.device_id].coordinator.refreshes == 1

    runtime.openapi.error = ApiCommandError(190, "nope")
    with pytest.raises(HomeAssistantError):
        await hass.services.async_call(
            "button", "press", {"entity_id": "button.living_room_next_image"}, blocking=True
        )


async def test_rotation_controls(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    scheduler = runtime.scheduler
    switch = "switch.living_room_rotation"
    select = "select.living_room_rotation_album"
    number = "number.living_room_rotation_interval"

    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    assert hass.states.get(number).state == "60"  # type: ignore[union-attr]
    assert hass.states.get(select).attributes["options"] == ["Summer", "Winter"]  # type: ignore[union-attr]

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call("switch", "turn_on", {"entity_id": switch}, blocking=True)

    await hass.services.async_call(
        "select", "select_option", {"entity_id": select, "option": "Winter"}, blocking=True
    )
    await hass.services.async_call(
        "number", "set_value", {"entity_id": number, "value": 30}, blocking=True
    )
    await hass.services.async_call("switch", "turn_on", {"entity_id": switch}, blocking=True)
    rotation = scheduler.rotation_for_frame(GEN2.device_id)
    assert rotation is not None
    assert (rotation.album_id, rotation.interval_minutes, rotation.enabled) == ("a2", 30, True)
    assert hass.states.get(switch).state == "on"  # type: ignore[union-attr]
    assert hass.states.get(select).state == "Winter"  # type: ignore[union-attr]

    await hass.services.async_call("switch", "turn_off", {"entity_id": switch}, blocking=True)
    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    assert scheduler.rotation_for_frame(GEN2.device_id).interval_minutes == 30  # type: ignore[union-attr]

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            "number", "set_value", {"entity_id": number, "value": 5}, blocking=True
        )


async def _chosen_rotation(hass: HomeAssistant, runtime: Any) -> Rotation:
    await hass.services.async_call(
        "select",
        "select_option",
        {"entity_id": "select.living_room_rotation_album", "option": "Winter"},
        blocking=True,
    )
    rotation = runtime.scheduler.rotation_for_frame(GEN2.device_id)
    assert rotation is not None
    return rotation  # type: ignore[no-any-return]


async def test_select_album_writes_album_ids(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    rotation = await _chosen_rotation(hass, runtime)
    assert (rotation.album_id, rotation.album_ids, rotation.source) == ("a2", ["a2"], "albums")
    select = "select.living_room_rotation_album"
    # Another source has no album to show.
    await runtime.scheduler.upsert(replace(rotation, source="library", album_id="", album_ids=[]))
    await hass.async_block_till_done()
    assert hass.states.get(select).state == "unknown"  # type: ignore[union-attr]


async def test_entity_created_rotation_does_not_replace_the_wall(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    rotation = await _chosen_rotation(hass, runtime)
    assert rotation.replaces_place is False
    assert rotation.mode == "rotate"


async def test_rotation_switch_is_off_for_static(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    switch = "switch.living_room_rotation"
    rotation = await _chosen_rotation(hass, runtime)
    await hass.services.async_call("switch", "turn_on", {"entity_id": switch}, blocking=True)
    assert hass.states.get(switch).state == "on"  # type: ignore[union-attr]
    await runtime.scheduler.upsert(replace(rotation, enabled=True, mode="static"))
    await hass.async_block_till_done()
    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    # Turning it on brings the rotation back: the mode follows the switch.
    await hass.services.async_call("switch", "turn_on", {"entity_id": switch}, blocking=True)
    assert hass.states.get(switch).state == "on"  # type: ignore[union-attr]
    assert runtime.scheduler.rotation_for_frame(GEN2.device_id).mode == "rotate"  # type: ignore[union-attr]


async def test_frame_found_later_gets_entities(hass: HomeAssistant) -> None:
    entry, runtime = await setup_entry(hass, [GEN1])
    status = make_status(GEN2.device_id, 1)
    rt = FakeFrameRuntime(GEN2, FakeCoordinator(hass, entry, status), FakeQueue())
    runtime.frames[GEN2.device_id] = rt
    for listener in list(runtime.frame_listeners):
        listener(rt)
    await hass.async_block_till_done()
    assert "display_mode" in ids(hass, GEN2.device_id)


async def test_data_age_ticks(hass: HomeAssistant, freezer: FrozenDateTimeFactory) -> None:
    freezer.move_to(NOW)
    # data_age is disabled by default. Enabling it in the registry before setup avoids the
    # delayed entry reload that enabling a live entity schedules.
    reg = er.async_get(hass)
    entity_id = reg.async_get_or_create(
        "sensor", DOMAIN, f"{GEN2.device_id}_data_age", suggested_object_id="living_room_data_age"
    ).entity_id
    await setup_entry(hass, [GEN2])
    freezer.move_to(NOW + timedelta(seconds=30))
    async_fire_time_changed(hass, NOW + timedelta(seconds=61))
    await hass.async_block_till_done()
    state = hass.states.get(entity_id)
    assert state is not None and state.state == "30"


async def test_update_entity_reads_the_status(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN1])
    assert await async_setup_component(hass, "homeassistant", {})
    entity_id = er.async_get(hass).async_get_entity_id("image", DOMAIN, f"{GEN1.device_id}_current")
    await hass.services.async_call(
        "homeassistant", "update_entity", {"entity_id": entity_id}, blocking=True
    )
    assert runtime.frames[GEN1.device_id].coordinator.refreshes == 1


async def test_image_state_follows_image_changes_not_polls(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN1, GEN2])
    reg = er.async_get(hass)
    gen1 = reg.async_get_entity_id("image", DOMAIN, f"{GEN1.device_id}_current")
    gen2 = reg.async_get_entity_id("image", DOMAIN, f"{GEN2.device_id}_current")
    assert gen1 is not None and gen2 is not None
    coordinator = runtime.frames[GEN1.device_id].coordinator
    later = NOW + timedelta(minutes=15)

    # A poll that reports the same image again does not claim a new picture.
    same = ReportedImage("img/a.jpg", "https://x/img/a.jpg?sig=2", later, shown_since=NOW)
    coordinator.async_set_updated_data(replace(coordinator.data, reported=same, observed_at=later))
    await hass.async_block_till_done()
    assert hass.states.get(gen1).state == NOW.isoformat()  # type: ignore[union-attr]

    changed = ReportedImage("img/b.jpg", "https://x/img/b.jpg?sig=3", later, shown_since=later)
    coordinator.async_set_updated_data(replace(coordinator.data, reported=changed))
    await hass.async_block_till_done()
    assert hass.states.get(gen1).state == later.isoformat()  # type: ignore[union-attr]

    # Gen 1's own slideshow can change the picture without the cloud noticing.
    assert hass.states.get(gen1).attributes["reported_may_lag"] is True  # type: ignore[union-attr]
    gen2_coordinator = runtime.frames[GEN2.device_id].coordinator
    gen2_coordinator.async_set_updated_data(replace(gen2_coordinator.data, display_mode=0))
    await hass.async_block_till_done()
    assert hass.states.get(gen2).attributes["reported_may_lag"] is False  # type: ignore[union-attr]


# --------------------------------------------------------------- how the frame hangs

ORIENTATION_OF = {0: "portrait", 90: "landscape", 180: "portrait", 270: "landscape"}


def _hang_ids(hass: HomeAssistant, frame: FrameInfo) -> tuple[str, str]:
    reg = er.async_get(hass)
    flip = reg.async_get_entity_id("button", DOMAIN, f"{frame.device_id}_flip")
    select = reg.async_get_entity_id("select", DOMAIN, f"{frame.device_id}_orientation")
    assert flip is not None and select is not None
    return flip, select


@pytest.mark.parametrize("frame", [GEN1, GEN2, UNKNOWN], ids=["gen1", "gen2", "unknown"])
async def test_flip_is_a_config_button_on_every_frame(
    hass: HomeAssistant, frame: FrameInfo
) -> None:
    await setup_entry(hass, [frame])
    flip, _ = _hang_ids(hass, frame)
    entry = er.async_get(hass).async_get(flip)
    assert entry is not None
    assert entry.entity_category is EntityCategory.CONFIG
    assert entry.translation_key == "flip"
    assert entry.disabled_by is None


@pytest.mark.parametrize("frame", [GEN1, GEN2], ids=["gen1", "gen2"])
@pytest.mark.parametrize(("mounting", "flipped"), [(0, 180), (90, 270), (180, 0), (270, 90)])
async def test_flip_turns_the_mounting_by_half_a_turn(
    hass: HomeAssistant, frame: FrameInfo, mounting: int, flipped: int
) -> None:
    _, runtime = await setup_entry(hass, [replace(frame, mounting=mounting)])
    flip, select = _hang_ids(hass, frame)
    assert hass.states.get(select).state == ORIENTATION_OF[mounting]  # type: ignore[union-attr]
    changes: list[Any] = []
    async_dispatcher_connect(hass, SIGNAL_CHANGED, lambda kind, _d: changes.append(kind))

    await hass.services.async_call("button", "press", {"entity_id": flip}, blocking=True)
    await hass.async_block_till_done()
    assert runtime.frames[frame.device_id].frame.mounting == flipped
    # Upside down keeps the orientation: portrait stays portrait, landscape stays landscape.
    assert hass.states.get(select).state == ORIENTATION_OF[mounting]  # type: ignore[union-attr]
    assert changes == ["frames"]
    # No command reaches the cloud: the frame cannot be turned remotely.
    assert runtime.openapi.calls == []

    await hass.services.async_call("button", "press", {"entity_id": flip}, blocking=True)
    assert runtime.frames[frame.device_id].frame.mounting == mounting


@pytest.mark.parametrize("frame", [GEN1, GEN2], ids=["gen1", "gen2"])
@pytest.mark.parametrize(
    ("mounting", "option", "expected"),
    [
        (0, "portrait", 0),
        (0, "landscape", 270),
        (90, "portrait", 180),
        (90, "landscape", 90),
        (180, "portrait", 180),
        (180, "landscape", 90),
        (270, "portrait", 0),
        (270, "landscape", 270),
    ],
)
async def test_orientation_select_keeps_an_upside_down_hang(
    hass: HomeAssistant, frame: FrameInfo, mounting: int, option: str, expected: int
) -> None:
    _, runtime = await setup_entry(hass, [replace(frame, mounting=mounting)])
    _, select = _hang_ids(hass, frame)
    assert hass.states.get(select).attributes["options"] == ["portrait", "landscape"]  # type: ignore[union-attr]
    await hass.services.async_call(
        "select", "select_option", {"entity_id": select, "option": option}, blocking=True
    )
    await hass.async_block_till_done()
    assert runtime.frames[frame.device_id].frame.mounting == expected
    assert hass.states.get(select).state == option  # type: ignore[union-attr]


# ------------------------------------------------------------------------------------ sleep


def _entity(hass: HomeAssistant, domain: str, unique_suffix: str) -> str:
    reg = er.async_get(hass)
    found = [
        e.entity_id
        for e in reg.entities.values()
        if e.domain == domain and e.unique_id.endswith(unique_suffix)
    ]
    assert len(found) == 1, found
    return found[0]


async def test_frame_sleep_switch_reflects_own_hold_only(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    sleep = runtime.scheduler.sleep
    switch = _entity(hass, "switch", f"{GEN2.device_id}_sleep")
    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    # Plan state and a hold on the whole home are not the frame's own hold.
    await sleep.add_hold(("home", None), None, "switch")
    await hass.async_block_till_done()
    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    await hass.services.async_call("switch", "turn_on", {"entity_id": switch}, blocking=True)
    assert hass.states.get(switch).state == "on"  # type: ignore[union-attr]
    await hass.services.async_call("switch", "turn_off", {"entity_id": switch}, blocking=True)
    assert hass.states.get(switch).state == "off"  # type: ignore[union-attr]
    # Turning off removed only its own hold: the home hold stays.
    assert [h.target_type for h in sleep.holds()] == ["home"]


async def test_home_sleep_switch_on_service_device(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    switch = er.async_get(hass).async_get_entity_id("switch", DOMAIN, "hub_sleep")
    assert switch is not None
    entity = er.async_get(hass).async_get(switch)
    hub = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, "hub"), "hub")
    assert entity is not None and hub is not None
    assert entity.device_id == hub.id


async def test_plan_switch_toggles_enabled_and_is_removed_with_plan(hass: HomeAssistant) -> None:
    from custom_components.artframe_studio.models import SleepPlan  # noqa: PLC0415

    _, runtime = await setup_entry(hass, [GEN2])
    sleep = runtime.scheduler.sleep
    await sleep.upsert_plan(SleepPlan("night", "Nacht", None, "home", None, []))
    await hass.async_block_till_done()
    switch = _entity(hass, "switch", "_plan_night")
    assert hass.states.get(switch).state == "on"  # type: ignore[union-attr]
    await hass.services.async_call("switch", "turn_off", {"entity_id": switch}, blocking=True)
    assert not sleep.plans()[0].enabled
    await sleep.delete_plan("night")
    await hass.async_block_till_done()
    assert er.async_get(hass).async_get(switch) is None


async def test_asleep_binary_sensor_reasons_and_until(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    from custom_components.artframe_studio.models import SleepPlan  # noqa: PLC0415

    freezer.move_to("2026-12-14 23:00:00+00:00")
    await hass.config.async_set_time_zone("UTC")
    _, runtime = await setup_entry(hass, [GEN2])
    sensor = _entity(hass, "binary_sensor", f"{GEN2.device_id}_asleep")
    assert hass.states.get(sensor).state == "off"  # type: ignore[union-attr]
    window = {"days": list(range(7)), "start": "22:00", "end": "07:00"}
    await runtime.scheduler.sleep.upsert_plan(
        SleepPlan("night", None, None, "home", None, [window])
    )
    await hass.async_block_till_done()
    state = hass.states.get(sensor)
    assert state is not None and state.state == "on"
    assert state.attributes["reason"] == ["plan"]
    assert state.attributes["plan_ids"] == ["night"]
    assert state.attributes["until"] == "2026-12-15T07:00:00+00:00"


async def test_frames_hang_on_service_device(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    devices = dr.async_get(hass)
    hub = devices.async_get_device_by_identifier((DOMAIN, "hub"), "hub")
    frame = devices.async_get_device_by_identifier((DOMAIN, GEN2.device_id), "hub")
    assert hub is not None and frame is not None
    assert frame.via_device_id == hub.id


# ---------------------------------------------------------------------- service device


def _hub(hass: HomeAssistant, domain: str, key: str) -> str:
    entity_id = er.async_get(hass).async_get_entity_id(domain, DOMAIN, f"hub_{key}")
    assert entity_id is not None, key
    return entity_id


def _state(hass: HomeAssistant, entity_id: str) -> Any:
    state = hass.states.get(entity_id)
    assert state is not None, entity_id
    return state


HUB_KEYS = {
    ("sensor", "api_calls"): EntityCategory.DIAGNOSTIC,
    ("sensor", "api_budget"): EntityCategory.DIAGNOSTIC,
    ("sensor", "library_images"): None,
    ("binary_sensor", "cloud"): EntityCategory.DIAGNOSTIC,
    ("binary_sensor", "app_login"): EntityCategory.DIAGNOSTIC,
}


async def _setup_with_app(hass: HomeAssistant) -> FakeRuntime:
    """Set up with a working app account."""
    _, runtime = await setup_entry(hass, [GEN2], app_connection="ok")
    return runtime


async def test_hub_entities_sit_on_the_service_device_and_are_enabled(
    hass: HomeAssistant,
) -> None:
    await _setup_with_app(hass)
    reg = er.async_get(hass)
    hub = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, "hub"), "hub")
    assert hub is not None
    for (domain, key), category in HUB_KEYS.items():
        entry = reg.async_get(_hub(hass, domain, key))
        assert entry is not None
        assert entry.device_id == hub.id, key
        assert entry.entity_category == category, key
        assert entry.translation_key == key
        assert entry.disabled_by is None, key


async def test_app_login_sensor_only_with_an_app_account(hass: HomeAssistant) -> None:
    await setup_entry(hass, [GEN2])
    reg = er.async_get(hass)
    assert reg.async_get_entity_id("binary_sensor", DOMAIN, "hub_app_login") is None
    assert reg.async_get_entity_id("binary_sensor", DOMAIN, "hub_cloud") is not None


async def test_api_calls_count_the_limiter_by_kind(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to(NOW)
    _, runtime = await setup_entry(hass, [GEN2])
    sensor = _hub(hass, "sensor", "api_calls")
    assert _state(hass, sensor).state == "0"
    for kind in ("status", "status", "status", "command", "command", "confirm"):
        await runtime.limiter.acquire(kind)
    # The limiter tells its listeners at most once a second, the last value trails.
    freezer.tick(timedelta(seconds=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    state = _state(hass, sensor)
    assert state.state == "6"
    assert state.attributes["state_class"] == "total_increasing"
    assert {k: state.attributes[k] for k in ("status_reads", "commands", "confirmations")} == {
        "status_reads": 3,
        "commands": 2,
        "confirmations": 1,
    }
    assert "app_calls" not in state.attributes


async def test_api_calls_name_app_calls_with_an_app_account(hass: HomeAssistant) -> None:
    runtime = await _setup_with_app(hass)
    runtime.app = object()
    await runtime.limiter.acquire("app")
    await hass.async_block_till_done()
    state = _state(hass, _hub(hass, "sensor", "api_calls"))
    # App calls have their own limit: listed, never counted in the state.
    assert (state.state, state.attributes["app_calls"]) == ("0", 1)


async def test_api_calls_start_over_at_midnight_without_a_call(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    await hass.config.async_set_time_zone("UTC")
    freezer.move_to("2026-12-14 23:59:00+00:00")
    _, runtime = await setup_entry(hass, [GEN2])
    await runtime.limiter.acquire("status")
    await runtime.limiter.acquire("status")
    freezer.tick(timedelta(seconds=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    sensor = _hub(hass, "sensor", "api_calls")
    assert _state(hass, sensor).state == "2"
    freezer.move_to("2026-12-15 00:00:00+00:00")
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "0"


async def test_budget_sensor_follows_the_share(
    hass: HomeAssistant, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to(NOW)
    _, runtime = await setup_entry(hass, [GEN2])
    sensor = _hub(hass, "sensor", "api_budget")
    runtime.limiter.set_share(20)
    await hass.async_block_till_done()
    state = _state(hass, sensor)
    assert state.state == "ok"
    assert state.attributes["options"] == ["ok", "warning", "exhausted"]
    assert {k: state.attributes[k] for k in ("used", "daily_share", "remaining")} == {
        "used": 0,
        "daily_share": 20,
        "remaining": 20,
    }
    for _ in range(17):
        await runtime.limiter.acquire("command")
    freezer.tick(timedelta(seconds=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert (_state(hass, sensor).state, _state(hass, sensor).attributes["remaining"]) == (
        "warning",
        3,
    )
    for _ in range(3):
        await runtime.limiter.acquire("command")
    freezer.tick(timedelta(seconds=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert (_state(hass, sensor).state, _state(hass, sensor).attributes["remaining"]) == (
        "exhausted",
        0,
    )


async def test_library_sensor_follows_image_changes(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    sensor = _hub(hass, "sensor", "library_images")
    assert _state(hass, sensor).state == "0"
    runtime.library.images = 3
    async_dispatcher_send(hass, SIGNAL_CHANGED, "albums", None)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "0"
    async_dispatcher_send(hass, SIGNAL_CHANGED, "images", {"change": "upsert", "image_ids": ["a"]})
    await hass.async_block_till_done()
    state = _state(hass, sensor)
    assert (state.state, state.attributes["state_class"]) == ("3", "measurement")


async def test_cloud_sensor_follows_the_frame_reads(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN1, GEN2])
    sensor = _hub(hass, "binary_sensor", "cloud")
    assert _state(hass, sensor).state == "on"
    assert _state(hass, sensor).attributes["device_class"] == "connectivity"
    gen1 = runtime.frames[GEN1.device_id].coordinator
    gen2 = runtime.frames[GEN2.device_id].coordinator
    gen1.async_set_update_error(UpdateFailed("down"))
    await hass.async_block_till_done()
    # One frame still answered: the cloud is reachable.
    assert _state(hass, sensor).state == "on"
    gen2.async_set_update_error(UpdateFailed("down"))
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "off"
    for coordinator in (gen1, gen2):
        coordinator.async_set_updated_data(coordinator.data)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "on"
    # A used up budget stops the reads; it is no sign of a lost connection.
    for coordinator in (gen1, gen2):
        failure = UpdateFailed("budget")
        failure.__cause__ = ApiBudgetError("used up")
        coordinator.async_set_update_error(failure)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "unknown"
    gen2.async_set_updated_data(gen2.data)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "on"


async def test_cloud_sensor_follows_a_frame_found_later(hass: HomeAssistant) -> None:
    _, runtime = await setup_entry(hass, [GEN2])
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    status = make_status(GEN1.device_id, None)
    later = FakeFrameRuntime(GEN1, FakeCoordinator(hass, entry, status), FakeQueue())
    runtime.frames[GEN1.device_id] = later
    for listener in list(runtime.frame_listeners):
        listener(later)
    await hass.async_block_till_done()
    runtime.frames[GEN2.device_id].coordinator.async_set_update_error(UpdateFailed("down"))
    await hass.async_block_till_done()
    sensor = _hub(hass, "binary_sensor", "cloud")
    assert _state(hass, sensor).state == "on"
    later.coordinator.async_set_update_error(UpdateFailed("down"))
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "off"


async def test_app_login_sensor_turns_on_when_the_login_must_be_renewed(
    hass: HomeAssistant,
) -> None:
    runtime = await _setup_with_app(hass)
    sensor = _hub(hass, "binary_sensor", "app_login")
    assert _state(hass, sensor).state == "off"
    assert _state(hass, sensor).attributes["device_class"] == "problem"
    runtime.app_connection = "needs_login"
    async_dispatcher_send(hass, SIGNAL_CHANGED, "app_auth", None)
    await hass.async_block_till_done()
    assert _state(hass, sensor).state == "on"


async def test_hub_entities_unavailable_after_unload(hass: HomeAssistant) -> None:
    await _setup_with_app(hass)
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    for domain, key in HUB_KEYS:
        assert _state(hass, _hub(hass, domain, key)).state == "unavailable", key


@pytest.mark.parametrize(
    ("language", "names"),
    [
        (
            "de",
            {
                ("sensor", "api_calls"): "Hub Abrufe heute",
                ("sensor", "api_budget"): "Hub Abrufbudget",
                ("sensor", "library_images"): "Hub Bilder in der Bibliothek",
                ("binary_sensor", "cloud"): "Hub SwitchBot-Cloud",
                ("binary_sensor", "app_login"): "Hub App-Anmeldung",
                ("switch", "sleep"): "Hub Ruhemodus",
            },
        ),
        (
            "en",
            {
                ("sensor", "api_calls"): "Hub API calls today",
                ("sensor", "api_budget"): "Hub Daily budget",
                ("sensor", "library_images"): "Hub Images in library",
                ("binary_sensor", "cloud"): "Hub SwitchBot cloud",
                ("binary_sensor", "app_login"): "Hub App login",
                ("switch", "sleep"): "Hub Sleep mode",
            },
        ),
    ],
)
async def test_hub_entity_names_follow_the_server_language(
    hass: HomeAssistant, language: str, names: dict[tuple[str, str], str]
) -> None:
    # Home Assistant names entities in the server language, not in the user's profile language.
    hass.config.language = language
    await _setup_with_app(hass)
    for (domain, key), name in names.items():
        assert _state(hass, _hub(hass, domain, key)).attributes["friendly_name"] == name


async def test_budget_states_are_translated(hass: HomeAssistant) -> None:
    await _setup_with_app(hass)
    de = await async_get_translations(hass, "de", "entity", {DOMAIN})
    prefix = f"component.{DOMAIN}.entity.sensor.api_budget.state"
    assert [de[f"{prefix}.{s}"] for s in ("ok", "warning", "exhausted")] == [
        "Im Rahmen",
        "Knapp",
        "Aufgebraucht",
    ]
