"""Stand-ins for the modules loaded lazily at setup (coordinator, delivery, scheduler, panel).

The setup code imports them lazily, so tests register fake modules in ``sys.modules``.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime
import json
from pathlib import Path
import sys
import types
from typing import Any
from unittest.mock import AsyncMock, patch

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.common import MockConfigEntry, mock_component
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio import scheduler as real_scheduler
from custom_components.artframe_studio.const import (
    CONF_SECRET,
    CONF_TOKEN,
    DOMAIN,
)
from custom_components.artframe_studio.models import Delivery, DeliveryPhase, FrameSyncStatus
from tests.conftest import load_fixture

PKG = f"custom_components.{DOMAIN}"
DEVICES_URL = "https://api.switch-bot.com/v1.1/devices"
TOKEN = "tok-secret-value"
SECRET = "sec-secret-value"


@dataclass
class Spy:
    """Counts what the fake modules were asked to do."""

    started: int = 0
    stopped: int = 0
    domain_setups: dict[str, int] = field(default_factory=dict)
    queues: dict[str, FakeQueue] = field(default_factory=dict)
    scheduler: FakeScheduler | None = None

    @property
    def active(self) -> int:
        return self.started - self.stopped


class FakeCoordinator:
    """Frame coordinator stand-in."""

    spy: Spy

    def __init__(
        self,
        hass: Any,
        entry: Any,
        frame: Any,
        openapi: Any,
        limiter: Any,
        *,
        app: Any = None,
        shown: Any = None,
        readings: Any = None,
    ) -> None:
        self.frame = frame
        self.shown = shown
        self.readings = readings
        self.data = None
        self.spy.started += 1

    async def async_refresh(self) -> None:
        return None

    async def async_shutdown(self) -> None:
        self.spy.stopped += 1


class FakeQueue:
    """Delivery queue stand-in that records every call."""

    spy: Spy

    def __init__(
        self,
        hass: Any,
        entry: Any,
        frame: Any,
        coordinator: Any,
        openapi: Any,
        app: Any,
        lib: Any,
        sync: Any = None,
    ) -> None:
        self.frame = frame
        self.sync = sync
        self.submitted: list[dict[str, Any]] = []
        self.restored = 0
        self.resumed = False
        self.spy.queues[frame.device_id] = self
        self.spy.started += 1

    async def submit(self, image_id: str, **kwargs: Any) -> Delivery:
        self.submitted.append({"image_id": image_id, **kwargs})
        now = datetime.now(UTC)
        return Delivery(
            id=f"d{len(self.submitted)}-{self.frame.device_id}",
            device_id=self.frame.device_id,
            image_id=image_id,
            variant_key="k",
            priority=kwargs["priority"],
            phase=DeliveryPhase.QUEUED,
            created_at=now,
            updated_at=now,
            source=kwargs["source"],
            temporary_seconds=kwargs.get("temporary_seconds"),
            error=None,
            timings={},
        )

    async def restore(self) -> Delivery | None:
        self.restored += 1
        return None

    async def resume_after_restart(self) -> None:
        self.resumed = True

    def current(self) -> None:
        return None

    def history(self) -> list[Delivery]:
        return []

    async def async_unload(self) -> None:
        self.spy.stopped += 1


class FakePacer:
    """Shared download pacer stand-in."""

    def __init__(self, hass: Any) -> None:
        self.hass = hass


class FakeSync:
    """Frame sync stand-in: reports a fixed state and copies nothing."""

    def __init__(
        self, hass: Any, coordinator: Any, lib: Any, app: Any, pacer: Any, **_: Any
    ) -> None:
        self.coordinator = coordinator
        self.started = False
        self.after_turn: Any = None

    async def async_start(self) -> Any:
        self.started = True
        return lambda: None

    async def follow_mounting(self) -> bool:
        return True

    def schedule_follow_mounting(self) -> None:
        pass

    def status(self) -> FrameSyncStatus:
        return FrameSyncStatus("done", 0, 0, 0, 0, 0, None, None)

    def image_for_key(self, key: str | None) -> str | None:
        return None


class FakeScheduler:
    """Rotation scheduler stand-in."""

    spy: Spy

    def __init__(
        self,
        hass: Any,
        store: Any,
        queues: Any,
        lib: Any,
        limiter: Any,
        places: Any,
        *,
        daily_share: int = 0,
        battery: Any = None,
        runtime: Any = None,
        orientation: Any = None,
        sleep: Any = None,
        step: Any = None,
        album_count: Any = None,
        can_step: Any = None,
    ):
        self.sleep = sleep
        self.step = step
        self.album_count = album_count
        self.can_step = can_step
        self.queues = queues
        self.daily_share = daily_share
        self.battery = battery
        self.orientation = orientation
        self.upserted: list[Any] = []
        self.enabled: dict[str, bool] = {}
        self.spy.scheduler = self
        self.spy.started += 1

    async def load(self) -> None:
        return None

    def rotations(self) -> list[Any]:
        return list(self.upserted)

    def planned_per_day(self, device_id: str) -> float:
        return 0.0

    def targets_of(self, rotation: Any) -> list[str]:
        return [rotation.target_id]

    def never_runs(self, rotation: Any, device_id: str) -> bool:
        return False

    def async_add_listener(self, listener: Any) -> Any:
        return lambda: None

    async def upsert(self, rotation: Any) -> Any:
        self.upserted.append(rotation)
        return rotation

    async def set_enabled(self, rotation_id: str, enabled: bool) -> None:
        self.enabled[rotation_id] = enabled

    def unload(self) -> None:
        self.spy.stopped += 1


def _module(name: str, **attrs: Any) -> types.ModuleType:
    module = types.ModuleType(f"{PKG}.{name}")
    module.__dict__.update(attrs)
    return module


@pytest.fixture
def mock_deps(hass: HomeAssistant) -> None:
    """Mark the frontend dependencies as set up: hass_frontend is not installed here."""
    mock_component(hass, "frontend")
    mock_component(hass, "panel_custom")


@pytest.fixture
def spy(mock_deps: None, monkeypatch: pytest.MonkeyPatch) -> Iterator[Spy]:
    """Register fake modules and return the spy that counts their use."""
    spy = Spy()
    for cls in (FakeCoordinator, FakeQueue, FakeScheduler):
        cls.spy = spy

    def domain_setup(name: str) -> Any:
        async def async_setup(hass: HomeAssistant) -> None:
            spy.domain_setups[name] = spy.domain_setups.get(name, 0) + 1

        return async_setup

    fakes = {
        "coordinator": _module("coordinator", FrameCoordinator=FakeCoordinator),
        "delivery": _module("delivery", DeliveryQueue=FakeQueue),
        "frame_sync": _module("frame_sync", FrameSync=FakeSync, SyncPacer=FakePacer),
        # The real sleep module reads its scan helpers from the scheduler module.
        "scheduler": _module(
            "scheduler",
            RotationScheduler=FakeScheduler,
            LOOKAHEAD=real_scheduler.LOOKAHEAD,
            _minutes=real_scheduler._minutes,
            _next_minute=real_scheduler._next_minute,
        ),
        "websocket": _module("websocket", async_setup=domain_setup("websocket")),
        "http": _module("http", async_setup=domain_setup("http")),
        "panel": _module("panel", async_setup=domain_setup("panel")),
    }
    for name, module in fakes.items():
        monkeypatch.setitem(sys.modules, f"{PKG}.{name}", module)
    yield spy


@pytest.fixture
def config_dir(hass: HomeAssistant, tmp_path: Path) -> Path:
    """Point the config directory at a temp dir so the library never touches the repo."""
    hass.config.config_dir = str(tmp_path)
    return tmp_path


@pytest.fixture
def devices_mock(aioclient_mock: AiohttpClientMocker) -> AiohttpClientMocker:
    """Answer the OpenAPI device list with the four fixture frames."""
    aioclient_mock.get(DEVICES_URL, json=load_fixture("openapi_devices.json"))
    return aioclient_mock


def make_entry(**options: Any) -> MockConfigEntry:
    """Return a config entry with fixture credentials."""
    return MockConfigEntry(
        domain=DOMAIN,
        title="Art Frame Studio",
        data={CONF_TOKEN: TOKEN, CONF_SECRET: SECRET},
        options=options,
        unique_id="0123456789abcdef",
    )


@pytest.fixture(autouse=True)
def platforms() -> Iterator[None]:
    """Entity platforms are not under test here, so skip forwarding to them."""
    with (
        patch(
            "homeassistant.config_entries.ConfigEntries.async_forward_entry_setups",
            new=AsyncMock(),
        ),
        patch(
            "homeassistant.config_entries.ConfigEntries.async_unload_platforms",
            new=AsyncMock(return_value=True),
        ),
    ):
        yield


async def setup_integration(hass: HomeAssistant, **options: object) -> MockConfigEntry:
    """Add an entry with these options and set it up."""
    entry = make_entry(**options)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def dumps(value: Any) -> str:
    return json.dumps(value, default=str)
