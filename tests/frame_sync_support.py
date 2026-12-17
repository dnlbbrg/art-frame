"""Shared rig of the frame sync tests: one fake frame with a real sync and library."""

from collections.abc import AsyncIterator
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from homeassistant.core import HomeAssistant
import pytest
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.coordinator import FrameCoordinator, fetch_bytes
from custom_components.artframe_studio.frame_sync import FrameSync
from custom_components.artframe_studio.frame_sync_pacer import SyncPacer
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import LibraryImage

from .fakes import FakeApp, FakeFrame, FakeLimiter, FakeOpenApi, frame_info

PKG = "custom_components.artframe_studio"


class Side:
    """One frame: fake cloud, real coordinator, real sync, a shared real library."""

    def __init__(
        self,
        hass: HomeAssistant,
        mock: AiohttpClientMocker,
        library: Library,
        device_id: str = "AA0000000001",
        *,
        mounting: int = 0,
        app: bool = True,
        signed_out: bool = False,
        pacer: SyncPacer | None = None,
    ) -> None:
        self.hass = hass
        self.frame = FakeFrame(mock, device_id)
        # The cloud turns uploads by the angle set for the frame, as the real one does.
        self.frame.cloud_mounting = mounting
        self.openapi = FakeOpenApi(self.frame)
        self.info = frame_info(device_id=device_id, mounting=mounting)
        self.app = FakeApp(self.frame) if app else None
        self.library = library
        self.coordinator = FrameCoordinator(
            hass,
            None,
            self.info,
            self.openapi,  # type: ignore[arg-type]
            FakeLimiter(),  # type: ignore[arg-type]
            app=self.app,  # type: ignore[arg-type]
        )
        self.pacer = pacer or SyncPacer(hass)
        self.signed_out = signed_out
        self.sync = self.new_sync()

    def new_sync(self) -> FrameSync:
        return FrameSync(
            self.hass,
            self.coordinator,
            self.library,
            self.app,
            self.pacer,
            signed_out=self.signed_out,
        )

    def calls(self) -> tuple[int, int, int, int]:
        f = self.frame
        return (f.status_calls, f.list_calls, f.upload_calls, f.delete_calls)


def merge_runtime(library: Library, *sides: Side) -> Any:
    """The parts of the runtime a merge reads: library, syncs, no queues, a mute scheduler."""
    return SimpleNamespace(
        library=library,
        syncs={s.info.device_id: s.sync for s in sides},
        queues={},
        scheduler=SimpleNamespace(repoint_image=lambda old, new: None),
    )


@pytest.fixture(name="library")
async def frame_library(hass: HomeAssistant, tmp_path: Path) -> Library:
    lib = Library(hass, tmp_path / "library")
    await lib.load()
    return lib


@pytest.fixture(name="downloads")
def frame_downloads() -> list[str]:
    return []


@pytest.fixture(name="counted_fetch", autouse=True)
def frame_counted_fetch(downloads: list[str]) -> Any:
    """Count every download the sync makes."""

    async def fetch(hass: HomeAssistant, url: str) -> bytes:
        downloads.append(url)
        return await fetch_bytes(hass, url)

    with patch(f"{PKG}.frame_sync.fetch_bytes", fetch):
        yield


@pytest.fixture(name="pauses")
def frame_pauses() -> AsyncIterator[list[float]]:
    waited: list[float] = []

    async def pause(seconds: float) -> None:
        waited.append(seconds)

    with patch(f"{PKG}.frame_sync._pause", pause):
        yield waited  # type: ignore[misc]


async def imports(library: Library, frame: str | None = None) -> list[LibraryImage]:
    rows, _ = await library.list(None, 1000, view="imports", frame=frame)
    return rows


async def settle(hass: HomeAssistant) -> None:
    await hass.async_block_till_done(wait_background_tasks=True)
