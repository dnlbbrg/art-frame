"""Fake SwitchBot frame and clients shared by the delivery and coordinator tests."""

from __future__ import annotations

from datetime import datetime
import io
import random
from typing import TYPE_CHECKING, Any

from homeassistant.util import dt as dt_util
from PIL import Image

from custom_components.artframe_studio.api.errors import (
    ApiUnavailableError,
    FrameFullError,
)
from custom_components.artframe_studio.models import (
    AlbumEntry,
    Capability,
    FrameInfo,
    FrameStatus,
    ReportedImage,
    Support,
)

if TYPE_CHECKING:
    from pytest_homeassistant.test_util.aiohttp import AiohttpClientMocker

HOST = "https://img-test.s3.amazonaws.com"
DEVICE = "AA0000000001"


def pattern(seed: int, size: tuple[int, int] = (600, 800)) -> bytes:
    """Return a JPEG of coarse random blocks; different seeds differ in dHash."""
    rng = random.Random(seed)
    small = Image.new("L", (9, 8))
    small.putdata([rng.randrange(256) for _ in range(72)])
    img = small.resize(size, Image.Resampling.NEAREST).convert("RGB")
    out = io.BytesIO()
    img.save(out, "JPEG", quality=90)
    return out.getvalue()


def cloud_copy(data: bytes, mounting: int) -> bytes:
    """Return what the cloud stores of an upload to a frame hung at ``mounting``.

    The cloud turns every upload counter-clockwise by the angle set for the frame in the
    SwitchBot app (measured on a Gen 1 frame at 90 and Gen 2 frames at 270, 2026-12-12).
    """
    if mounting % 360 == 0:
        return data
    img = Image.open(io.BytesIO(data)).convert("RGB").rotate(mounting, expand=True)
    out = io.BytesIO()
    img.save(out, "JPEG", quality=90)
    return out.getvalue()


def frame_info(**overrides: Any) -> FrameInfo:
    """Return a Gen 2 frame with every capability supported."""
    values: dict[str, Any] = {
        "device_id": "AA0000000001",
        "name": "Hallway",
        "model": "AI Art Frame 2",
        "generation": 2,
        "firmware": "1.0",
        "capabilities": dict.fromkeys(Capability, Support.SUPPORTED),
    }
    values.update(overrides)
    return FrameInfo(**values)


class FakeLimiter:
    """Just enough of RequestLimiter for the coordinator."""

    def __init__(self) -> None:
        """Start calm."""
        from datetime import timedelta  # noqa: PLC0415

        self.interval = timedelta(minutes=15)

    def idle_interval(self) -> Any:
        """Return the configured interval."""
        return self.interval

    def record_success(self, account: str | None = None, sent_at: datetime | None = None) -> None:
        """Ignore."""


class FakeFrame:
    """One simulated frame with an album, shared by the fake OpenAPI and app clients."""

    def __init__(self, aioclient_mock: AiohttpClientMocker, device_id: str = "AA0000000001"):
        """Create an empty frame that shows nothing."""
        self.device_id = device_id
        self._mock = aioclient_mock
        self.album: list[dict[str, Any]] = []  # newest first
        self.displayed: str | None = None
        self.online: bool | None = True
        self.next_id = 1
        self.pending: list[list[Any]] = []  # [polls_left, key]
        self.upload_delay_polls = 0
        self.show_other_on_upload = False
        # Gen 1: an upload joins the album but is not put on display.
        self.display_on_upload = True
        self.upload_calls = 0
        self.delete_calls = 0
        self.status_calls = 0
        self.status_kinds: list[str] = []
        self.list_calls = 0
        self.lose_upload_reply = False
        self.lose_delete_reply = False
        self.upload_error: Exception | None = None
        self.before_delete: Any = None
        self.uploaded: list[bytes] = []
        # The angle set for the frame in the SwitchBot app: the cloud turns uploads by it.
        self.cloud_mounting = 0

    def _new_object(self, data: bytes) -> str:
        key = f"obj{self.next_id}.jpg"
        self._mock.get(f"{HOST}/{key}", content=data)
        return key

    def add(self, data: bytes, title: str | None = None) -> str:
        """Put an image in the album (not displayed). Return its object key."""
        key = self._new_object(data)
        self.album.insert(0, {"id": self.next_id, "key": key, "title": title})
        self.next_id += 1
        return key

    def show(self, data: bytes) -> str:
        """Display an image that is also in the album."""
        key = self.add(data)
        self.displayed = key
        return key


class FakeOpenApi:
    """OpenApiClient stand-in driven by a FakeFrame."""

    def __init__(self, frame: FakeFrame) -> None:
        """Bind to the frame."""
        self.f = frame

    async def status(self, device_id: str, kind: str = "status") -> FrameStatus:
        """Report the displayed image, applying delayed uploads."""
        f = self.f
        f.status_calls += 1
        f.status_kinds.append(kind)
        for item in list(f.pending):
            item[0] -= 1
            if item[0] <= 0:
                f.displayed = item[1]
                f.pending.remove(item)
        now = dt_util.utcnow()
        reported = ReportedImage(f.displayed, f"{HOST}/{f.displayed}", now) if f.displayed else None
        return FrameStatus(device_id, f.online, 80, 0, "1.0", reported, now)

    async def upload(self, device_id: str, jpeg: bytes) -> None:
        """Store the image on the frame unless an error is scripted."""
        f = self.f
        f.upload_calls += 1
        if f.upload_error is not None:
            raise f.upload_error
        if len(f.album) >= 10:
            raise FrameFullError("album full")
        f.uploaded.append(jpeg)
        data = pattern(999) if f.show_other_on_upload else cloud_copy(jpeg, f.cloud_mounting)
        key = f.add(data)
        if f.display_on_upload:
            f.pending.append([f.upload_delay_polls, key])
        if f.lose_upload_reply:
            raise ApiUnavailableError("reply lost")

    async def delete(self, device_id: str, which: str) -> tuple[int, int]:
        """Delete the oldest album entry."""
        f = self.f
        f.delete_calls += 1
        if f.before_delete is not None:
            await f.before_delete()
        removed = f.album.pop()
        if f.displayed == removed["key"]:
            f.displayed = None
        if f.lose_delete_reply:
            raise ApiUnavailableError("reply lost")
        return removed["id"], len(f.album)


class FakeApp:
    """AppClient stand-in."""

    def __init__(self, frame: FakeFrame) -> None:
        """Bind to the frame."""
        self.f = frame

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        """Return the album newest first."""
        self.f.list_calls += 1
        return [
            AlbumEntry(
                album_id=e["id"],
                image_index=i,
                angle=0,
                on_frame=True,
                thumb_url=f"{HOST}/{e['key']}",
                main_url=f"{HOST}/{e['key']}",
                title=e["title"],
                description=None,
                created_by_api=True,
            )
            for i, e in enumerate(self.f.album)
        ]
