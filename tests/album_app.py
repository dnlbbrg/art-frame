"""App client stand-in for tests that hand it the album entries themselves."""

from __future__ import annotations

from custom_components.artframe_studio.api.app_frame import FrameStorage
from custom_components.artframe_studio.models import AlbumEntry


class AlbumApp:
    """Holds one album per frame and takes pictures off it like the real app API."""

    calls_to_spare = True

    def __init__(
        self, albums: dict[str, list[AlbumEntry]], selected: int = 0, gen1: tuple[str, ...] = ()
    ) -> None:
        self.albums = albums
        self.gen1 = gen1
        self.selected = selected
        self.released: list[tuple[str, int]] = []
        self.forgotten: list[tuple[str, int]] = []

    async def list_album(self, device_id: str) -> list[AlbumEntry]:
        return list(self.albums[device_id])

    async def frame_storage(self, device_id: str) -> FrameStorage:
        if device_id not in self.gen1:
            return FrameStorage(self.selected, None)
        dropped = {index for device, index in self.released if device == device_id}
        held = {e.image_index for e in self.albums[device_id] if e.on_frame} - dropped
        return FrameStorage(self.selected, frozenset(held | {self.selected} - {0}))

    async def wake_frame(self, device_id: str) -> None:
        assert device_id in self.gen1

    async def release_image(self, device_id: str, generation: int | None, index: int) -> None:
        self.released.append((device_id, index))

    async def forget_image(self, device_id: str, index: int) -> None:
        self.forgotten.append((device_id, index))
        self.albums[device_id] = [e for e in self.albums[device_id] if e.image_index != index]


def album_entry(number: int, index: int | None = None, *, on_frame: bool = True) -> AlbumEntry:
    """Return album entry ``number``; its picture link ends in that number."""
    url = f"https://img-example.s3.amazonaws.com/{number}"
    return AlbumEntry(
        number, index or number + 40, 0, on_frame, "t", url, f"Bild {number}", None, False
    )
