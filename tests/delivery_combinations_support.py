"""Helpers for the delivery combination matrix.

A fake cloud built on ``tests/fakes.py`` that books every request on a real
``RequestLimiter``, keeps a timed request log, scripts upload outcomes, holds the
pipeline at chosen points and checks the no-image-loss rule at every delete.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable, Coroutine
from concurrent.futures import Future
from datetime import datetime
import hashlib
import time
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util
from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

from custom_components.artframe_studio.api.errors import (
    ApiAuthError,
    ApiBudgetError,
    ApiError,
    ApiNotSentError,
    FrameFullError,
)
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.capabilities import capabilities_for
from custom_components.artframe_studio.const import (
    ALBUM_FRESHNESS_SECONDS,
    FRAME_IMPORT_SOURCE,
    VARIANT_LANDSCAPE,
    VARIANT_PORTRAIT,
)
from custom_components.artframe_studio.coordinator import FrameCoordinator
from custom_components.artframe_studio.delivery import DeliveryQueue
from custom_components.artframe_studio.imaging_compare import same_image
from custom_components.artframe_studio.library import Library
from custom_components.artframe_studio.models import (
    Delivery,
    DeliveryPhase,
    FrameInfo,
    FrameStatus,
)

from .delivery_combinations_app import MatrixApp
from .fakes import HOST, FakeFrame, FakeOpenApi, pattern

# Model name and generation per generation label. "unknown" is a model the
# capability table does not know (read-only features plus upload).
GENERATIONS: dict[str, tuple[str, int | None]] = {
    "gen1": ("AI Art Frame", 1),
    "gen2": ("AI Art Frame 2", 2),
    "unknown": ("AI Art Frame Z", None),
}
STATUS_KEYS = {"battery", "version", "onlineStatus"}
COUNTED = ("status", "confirm", "upload", "delete")
UPLOAD_OUTCOMES = ("ok", "402", "unavailable", "401", "budget", "generic", "refused")
# Only turns a hang into a failure: every wait below awaits its real condition.
HANG_SECONDS = 600

TERMINAL = frozenset(
    {
        DeliveryPhase.SHOWN,
        DeliveryPhase.REPLACED,
        DeliveryPhase.UNCONFIRMED,
        DeliveryPhase.FAILED,
        DeliveryPhase.CANCELLED,
        DeliveryPhase.EXPIRED,
    }
)


def call[T](hass: HomeAssistant, coro: Coroutine[Any, Any, T]) -> T:
    """Run a coroutine on the hass loop from a worker thread (hypothesis bridge)."""
    name = getattr(coro, "__qualname__", repr(coro))
    future: Future[T] = asyncio.run_coroutine_threadsafe(coro, hass.loop)
    try:
        return future.result(timeout=HANG_SECONDS)
    except TimeoutError:
        future.cancel()
        raise AssertionError(f"{name} hung for {HANG_SECONDS} s of real time") from None


def sha(data: bytes) -> str:
    """Return the sha256 hex digest."""
    return hashlib.sha256(data).hexdigest()


def expected_geometry(mounting: int) -> tuple[int, int]:
    """Upload size for a mounting: portrait hangs get 1200x1600, landscape 1600x1200."""
    return VARIANT_PORTRAIT if mounting % 180 == 0 else VARIANT_LANDSCAPE


def matrix_frame_info(
    device_id: str,
    generation: str,
    *,
    app: bool,
    mounting: int = 0,
    mat: float = 0.0,
    background: str = "blur",
) -> FrameInfo:
    """Return a frame whose capabilities come from the real capability table."""
    model, gen = GENERATIONS[generation]
    return FrameInfo(
        device_id=device_id,
        name=f"Frame {device_id}",
        model=model,
        generation=gen,
        firmware="1.0",
        capabilities=capabilities_for(model, "1.0", STATUS_KEYS, app),
        mounting=mounting,
        mat_percent=mat,
        contain_background=background,
    )


def _upload_error(outcome: str) -> Exception:
    return {
        "402": FrameFullError("album full"),
        "401": ApiAuthError("401 unauthorized"),
        "budget": ApiBudgetError("daily share used"),
        "refused": ApiNotSentError("no connection was made"),
    }.get(outcome, ApiError("cloud answered 500"))


class MatrixFrame(FakeFrame):
    """FakeFrame with unique object keys, a timed log, scripted outcomes and hold points."""

    def __init__(self, mock: AiohttpClientMocker, device_id: str) -> None:
        """Create an empty frame."""
        super().__init__(mock, device_id)
        self.blobs: dict[str, bytes] = {}
        self.numbers: dict[int, str] = {}
        self.fail_downloads = False
        self.log: list[tuple[str, datetime]] = []
        self.outcomes: list[str] = []
        self.hold_before_send: asyncio.Event | None = None
        self.hold_after_send: asyncio.Event | None = None
        self.hold_after_delete: asyncio.Event | None = None
        # Set while the pipeline waits at a hold point, so a test can await that moment.
        self.parked = asyncio.Event()
        self.violations: list[str] = []
        self.library: Library | None = None
        # Delivery id the queue was working on at each upload attempt, and whether it was sent.
        self.current_id: Callable[[], str | None] = lambda: None
        self.sent: set[str] = set()
        self.describe: Callable[[], str] = lambda: ""
        # Matrix A sends dozens of images to one frame: the user keeps clearing its album.
        self.keep_room = False

    @property
    def at_gate(self) -> bool:
        """Return True while the pipeline waits at a hold point."""
        return self.parked.is_set()

    @at_gate.setter
    def at_gate(self, value: bool) -> None:
        if value:
            self.parked.set()
        else:
            self.parked.clear()

    def _new_object(self, data: bytes) -> str:
        key = f"{self.device_id.lower()}-obj{self.next_id}.jpg"
        self.blobs[key] = data
        url = f"{HOST}/{key}"
        if self.fail_downloads:
            self._mock.get(url, status=404)
        else:
            self._mock.get(url, content=data)
        return key

    def fill(self, count: int, seed_base: int, *, displayed_newest: bool) -> None:
        """Put `count` small images in the album, oldest first; optionally show the newest."""
        for i in range(count):
            self.add(pattern(seed_base + i, (90, 120)), title=f"old{i}")
        if displayed_newest and self.album:
            self.displayed = self.album[0]["key"]

    def count(self, kind: str) -> int:
        """Return how many requests of one kind the log holds."""
        return sum(1 for k, _ in self.log if k == kind)

    def counted(self) -> int:
        """Return today's requests that count against the OpenAPI budget (local midnight)."""
        midnight = dt_util.start_of_local_day()
        return sum(1 for k, t in self.log if k in COUNTED and t >= midnight)

    def add(self, data: bytes, title: str | None = None) -> str:
        """Put an image in the album and remember which number it got."""
        key = super().add(data, title)
        self.numbers[self.album[0]["index"]] = key
        return key

    async def check_delete(self, index: int | None = None) -> None:
        """V1 and the listing age rule, checked at the moment a delete reaches the cloud.

        ``index`` is the chosen picture. When the album lost it already, the frame holds its last
        copy outside the library, so that very picture needs the verified one.
        """
        now = dt_util.utcnow()
        lists = [t for k, t in self.log if k == "list"]
        if not lists or (now - lists[-1]).total_seconds() > ALBUM_FRESHNESS_SECONDS:
            self.violations.append("delete on a listing older than 60 s")
        if self.library is None:
            return
        images, _ = await self.library.list(None, limit=100_000, view="imports")
        verified = {i.sha256 for i in images if i.protected and i.source == FRAME_IMPORT_SOURCE}
        if index is not None and self.entry(index) is None:
            if sha(self.blobs[self.numbers[index]]) not in verified:
                self.violations.append(f"release without a verified copy of {self.numbers[index]}")
            return
        shown = self.blobs.get(self.displayed) if self.displayed else None
        for entry in self.album:
            if entry["key"] == self.displayed:
                continue
            # Defines "the same image" as dHash <= 6 plus dimensions: a second copy of
            # the picture on screen counts as displayed.
            if shown is not None and same_image(self.blobs[entry["key"]], shown):
                continue
            if sha(self.blobs[entry["key"]]) not in verified:
                self.violations.append(
                    f"delete without a verified copy of {entry['key']}"
                    f" (cloud shows {self.displayed}, {self.describe()})"
                )


class MatrixOpenApi(FakeOpenApi):
    """FakeOpenApi that books requests on a real limiter and obeys scripted outcomes."""

    f: MatrixFrame

    def __init__(self, frame: MatrixFrame, limiter: RequestLimiter) -> None:
        """Bind to the frame and the limiter."""
        super().__init__(frame)
        self.limiter = limiter

    async def status(self, device_id: str, kind: str = "status") -> FrameStatus:
        """Book the read, then report."""
        await self.limiter.acquire(kind, device_id=device_id)  # type: ignore[arg-type]
        self.f.log.append((kind, dt_util.utcnow()))
        return await super().status(device_id, kind)

    async def upload(self, device_id: str, jpeg: bytes) -> None:
        """Send one image, or fail as scripted."""
        f = self.f
        if f.hold_before_send is not None:
            f.at_gate = True
            await f.hold_before_send.wait()
            f.at_gate = False
        outcome = f.outcomes.pop(0) if f.outcomes else "ok"
        if outcome == "budget":
            # The limiter refuses before anything is sent.
            raise _upload_error(outcome)
        await self.limiter.acquire("command", device_id=device_id)
        f.log.append(("upload", dt_util.utcnow()))
        current = f.current_id()
        if current is not None and current in f.sent:
            f.violations.append(f"second upload of delivery {current}")
        if outcome in ("402", "401", "generic", "refused"):
            f.upload_calls += 1
            raise _upload_error(outcome)
        if f.keep_room:
            del f.album[5:]
        f.lose_upload_reply = outcome == "unavailable"
        try:
            await super().upload(device_id, jpeg)
        except FrameFullError:
            raise
        except Exception:
            if current is not None:
                f.sent.add(current)
            raise
        finally:
            f.lose_upload_reply = False
        if current is not None:
            f.sent.add(current)
        if f.hold_after_send is not None:
            f.at_gate = True
            await f.hold_after_send.wait()
            f.at_gate = False

    async def delete(self, device_id: str, which: str) -> tuple[int, int]:
        """Delete the oldest album image after checking V1."""
        f = self.f
        await self.limiter.acquire("command", device_id=device_id)
        f.log.append(("delete", dt_util.utcnow()))
        await f.check_delete()
        if not f.album:
            f.delete_calls += 1
            raise ApiError("the album is empty")
        result = await super().delete(device_id, which)
        if f.hold_after_delete is not None:
            f.at_gate = True
            await f.hold_after_delete.wait()
            f.at_gate = False
        return result


class Rig:
    """One frame: fake cloud, real coordinator, real queue, shared library and limiter."""

    def __init__(
        self,
        hass: HomeAssistant,
        mock: AiohttpClientMocker,
        library: Library,
        limiter: RequestLimiter,
        device_id: str,
        *,
        generation: str = "gen2",
        app: bool = False,
        mounting: int = 0,
        mat: float = 0.0,
        background: str = "blur",
    ) -> None:
        """Wire everything; call ``start`` before use."""
        self.hass = hass
        self.library = library
        self.limiter = limiter
        self.frame = MatrixFrame(mock, device_id)
        self.frame.library = library
        # The cloud turns every upload by the frame's mounting, like the real one.
        self.frame.cloud_mounting = mounting
        self.frame.generation = GENERATIONS[generation][1] or 2
        self.openapi = MatrixOpenApi(self.frame, limiter)
        self.app: MatrixApp | None = MatrixApp(self.frame, limiter) if app else None
        self.info = matrix_frame_info(
            device_id, generation, app=app, mounting=mounting, mat=mat, background=background
        )
        self.coordinator = FrameCoordinator(
            hass,
            None,
            self.info,
            self.openapi,  # type: ignore[arg-type]
            limiter,
            app=self.app,  # type: ignore[arg-type]
        )
        self.confirm_gate: asyncio.Event | None = None
        self.confirm_polls = 0
        original = self.coordinator.poll

        async def gated(*, confirm: bool = False) -> FrameStatus | None:
            if confirm and self.confirm_gate is not None:
                self.frame.at_gate = True
                await self.confirm_gate.wait()
                self.frame.at_gate = False
            if confirm:
                self.confirm_polls += 1
            return await original(confirm=confirm)

        self.coordinator.poll = gated  # type: ignore[method-assign]
        self.queue = self._new_queue()
        self.frame.current_id = lambda: self.queue._current_id
        self.frame.describe = lambda: f"coordinator cached {self.coordinator.cached_key}"

    def _new_queue(self) -> DeliveryQueue:
        return DeliveryQueue(
            self.hass,
            None,
            self.info,
            self.coordinator,
            self.openapi,  # type: ignore[arg-type]
            self.app,  # type: ignore[arg-type]
            self.library,
        )

    async def restart(
        self,
        *,
        app: bool | None = None,
        listener: Callable[[Delivery], None] | None = None,
    ) -> None:
        """Unload the queue and build a new one from storage (optionally with the app changed).

        ``listener`` is attached before the new queue resumes, so it sees every change.
        """
        await self.queue.async_unload()
        if app is not None and (self.app is not None) != app:
            self.app = MatrixApp(self.frame, self.limiter) if app else None
            self.info = matrix_frame_info(
                self.info.device_id,
                next(k for k, v in GENERATIONS.items() if v[0] == self.info.model),
                app=app,
                mounting=self.info.mounting,
                mat=self.info.mat_percent,
                background=self.info.contain_background,
            )
            self.coordinator.frame = self.info
            self.coordinator._app = self.app  # type: ignore[assignment]
        self.queue = self._new_queue()
        if listener is not None:
            self.queue.async_add_listener(listener)
        await self.queue.resume_after_restart()

    def find(self, delivery_id: str) -> Delivery | None:
        """Return the delivery by id from the queue's history."""
        return next((d for d in self.queue.history() if d.id == delivery_id), None)

    def phase(self, delivery_id: str) -> DeliveryPhase | None:
        """Return the delivery's phase, None when it fell out of the history."""
        found = self.find(delivery_id)
        return found.phase if found else None

    def booked(self) -> int:
        """Return what the limiter booked for this frame."""
        by_device = self.limiter.usage_snapshot()["by_device"]
        return int(by_device.get(self.info.device_id, 0))


async def wait_until(hass: HomeAssistant, predicate: Callable[[], bool], what: str) -> None:
    """Wait on real time (the freezer stops the loop clock) until predicate holds."""
    for _ in range(2000):
        if predicate():
            return
        await hass.async_add_executor_job(time.sleep, 0.005)
    raise AssertionError(f"timed out waiting for {what}")


async def quiesce(hass: HomeAssistant, rig: Rig) -> None:
    """Let the worker run until it is idle or parked at a hold point.

    The worker is a background task, so ``async_block_till_done`` does not wait for it nor for
    the executor jobs it starts. Await the worker task itself or the frame's parked event: a
    pass count or a clock here would only measure how busy the machine is.
    """
    while True:
        await hass.async_block_till_done()
        worker = rig.queue._worker
        if worker is None or worker.done() or rig.frame.at_gate:
            return
        parked = asyncio.ensure_future(rig.frame.parked.wait())
        try:
            await asyncio.wait({worker, parked}, return_when=asyncio.FIRST_COMPLETED)
        finally:
            parked.cancel()
