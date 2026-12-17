"""Seed the library like a used 0.1.7: pictures, titles, edits, albums, trashed pictures."""

from __future__ import annotations

from collections.abc import Awaitable
from dataclasses import dataclass
from typing import Any

import aiohttp
from ha_client import DOMAIN, Socket
from pictures import jpeg, upload
from recipes import KEYSTONE, PLAIN, TURNED

PORTRAIT = (1200, 1600)


@dataclass
class Library:
    """The ids the later seed steps build on."""

    landscape: list[str]
    portrait: list[str]
    trashed: list[str]
    albums: dict[str, str]  # name -> id

    @property
    def everything(self) -> list[str]:
        """Return every picture of the library, trashed ones last."""
        return [*self.landscape, *self.portrait, *self.trashed]


async def seed_library(session: aiohttp.ClientSession, access: str, ws: Socket) -> Library:
    """Add 6 live and 2 trashed pictures, edit some, group them in albums."""
    land = [await upload(session, access, f"Picture {n}", jpeg(n)) for n in range(1, 5)]
    port = [await upload(session, access, f"Portrait {n}", jpeg(n + 20, PORTRAIT)) for n in (1, 2)]
    spare = await upload(session, access, "Spare", jpeg(9))
    dusk = await upload(session, access, "Dusk", jpeg(10, PORTRAIT))

    def update(image_id: str, **fields: Any) -> Awaitable[Any]:
        return ws.call(f"{DOMAIN}/library/update", image_id=image_id, **fields)

    await update(
        land[0],
        title="Sunrise",
        description="Taken at the lake",
        tags=["lake", "morning"],
        focal=[0.3, 0.6],
    )
    # Umlauts and a long text must come back as they went in.
    await update(
        land[1], title="Abendrot über dem Bödensee", tags=["Äpfel", "größer"], protected=True
    )
    await update(port[0], title="Café am Fluss", description="Mittagspause, 12 °C")
    await update(land[3], adjustments={"brightness": 5, "contrast": -3})
    await ws.call(f"{DOMAIN}/library/save_edit", image_id=land[1], recipe=PLAIN)
    await ws.call(f"{DOMAIN}/library/save_edit", image_id=land[2], recipe=TURNED)
    await ws.call(f"{DOMAIN}/library/save_edit", image_id=port[0], recipe=KEYSTONE)
    # A trashed picture keeps its title and its edit: restoring it later must bring both back.
    await update(dusk, title="Dusk (trashed)", tags=["old"])
    await ws.call(f"{DOMAIN}/library/save_edit", image_id=dusk, recipe=KEYSTONE)
    await ws.call(f"{DOMAIN}/library/trash", image_ids=[spare, dusk])

    albums = {}
    for name, ids in (
        ("Morning", land[:3]),
        ("Evening", [*land[2:], port[1]]),
        ("Hochformat", port),
        ("Empty", []),
    ):
        albums[name] = (await ws.call(f"{DOMAIN}/album/create", name=name, image_ids=ids))["id"]
    await ws.call(f"{DOMAIN}/album/update", album_id=albums["Evening"], cover_image_id=land[3])
    return Library(land, port, [spare, dusk], albums)
