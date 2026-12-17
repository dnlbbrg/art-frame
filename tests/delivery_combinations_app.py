"""The app client of the delivery combination matrix."""

from __future__ import annotations

from typing import TYPE_CHECKING

from homeassistant.util import dt as dt_util

from custom_components.artframe_studio.api.app_frame import FrameStorage
from custom_components.artframe_studio.api.limiter import RequestLimiter
from custom_components.artframe_studio.models import AlbumEntry

from .fakes import FakeApp

if TYPE_CHECKING:
    from .delivery_combinations_support import MatrixFrame


class MatrixApp(FakeApp):
    """FakeApp that books app calls (never counted against the share) and logs listings."""

    f: MatrixFrame

    def __init__(self, frame: MatrixFrame, limiter: RequestLimiter) -> None:
        """Bind to the frame and the limiter."""
        super().__init__(frame)
        self.limiter = limiter

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        """List the album and log when."""
        await self.limiter.acquire("app")
        self.f.log.append(("list", dt_util.utcnow()))
        return await super().list_album(device_id)

    async def frame_storage(self, device_id: str) -> FrameStorage:
        """Book the read of the frame's memory."""
        await self.limiter.acquire("app")
        return await super().frame_storage(device_id)

    async def wake_frame(self, device_id: str) -> None:
        """Book the wake."""
        await self.limiter.acquire("app")
        await super().wake_frame(device_id)

    async def release_image(self, device_id: str, generation: int | None, index: int) -> None:
        """Drop one picture from the frame after checking V1."""
        await self.limiter.acquire("app")
        await self.f.check_delete(index)
        await super().release_image(device_id, generation, index)

    async def forget_image(self, device_id: str, index: int) -> None:
        """Drop one picture from the album after checking V1."""
        f = self.f
        for _ in range(2):  # the album, then the slideshow
            await self.limiter.acquire("app")
        await f.check_delete(index)
        await super().forget_image(device_id, index)
        if f.hold_after_delete is not None:
            f.at_gate = True
            await f.hold_after_delete.wait()
            f.at_gate = False
