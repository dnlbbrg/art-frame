"""Seed the frames' settings and the walls: a shipped photo and an own photo, with placements."""

from __future__ import annotations

from typing import Any

import aiohttp
from ha_client import DOMAIN, HA, Socket
from pictures import jpeg

FRAME, SECOND_FRAME, THIRD_FRAME = "AA0000000001", "AA0000000003", "AA0000000005"
FRAMES = (FRAME, SECOND_FRAME, THIRD_FRAME)


async def upload_background(
    session: aiohttp.ClientSession, access: str, name: str, data: bytes
) -> dict[str, Any]:
    """Add an own wall photo and return the background entry the panel gets."""
    form = aiohttp.FormData()
    form.add_field("name", name)
    form.add_field("file", data, filename=f"{name}.jpg", content_type="image/jpeg")
    headers = {"Authorization": f"Bearer {access}"}
    async with session.post(f"{HA}/api/{DOMAIN}/background", data=form, headers=headers) as reply:
        body = await reply.json()
    if reply.status != 200:
        raise RuntimeError(f"upload of the wall photo failed: {reply.status} {body}")
    entry: dict[str, Any] = body["background"]
    return entry


async def seed_frames(ws: Socket) -> None:
    """Name the frames and set what the frame settings page holds: hang, size, colour, mat."""
    update = f"{DOMAIN}/frame/update"
    await ws.call(
        update,
        device_id=FRAME,
        name="Office wall",
        mat_percent=7.5,
        contain_background="white",
        size_class="13.3",
        frame_color="black",
    )
    await ws.call(
        update,
        device_id=SECOND_FRAME,
        name="Wohnzimmer Süd",
        mounting=90,
        contain_background="#223344",
        size_class="7.1",
        frame_color="walnut",
    )
    await ws.call(update, device_id=THIRD_FRAME, name="Flur", mounting=180, mat_percent=12)


def _placement(device_id: str, x: float, y: float, width: float) -> dict[str, Any]:
    return {"device_id": device_id, "x": x, "y": y, "width": width}


async def seed_walls(
    session: aiohttp.ClientSession, access: str, ws: Socket, shipped: str
) -> dict[str, str]:
    """Create a place on a shipped photo and one on an own photo; return the place ids by name."""
    own = await upload_background(session, access, "Terrace wall", jpeg(31, (2000, 1000)))
    await ws.call(
        f"{DOMAIN}/background/update",
        background_id=own["id"],
        name="Terrasse",
        crop={"x": 0.05, "y": 0.1, "w": 0.9, "h": 0.8},
        measure={"x1": 0.2, "y1": 0.5, "x2": 0.6, "y2": 0.5, "mm": 2400},
        free_area={"x": 0.1, "y": 0.1, "w": 0.8, "h": 0.6},
    )
    places = {}
    for name, background in (("Living room", shipped), ("Terrasse", own["id"])):
        places[name] = (
            await ws.call(f"{DOMAIN}/place/create", name=name, background_id=background)
        )["id"]
    await ws.call(
        f"{DOMAIN}/place/placements",
        place_id=places["Living room"],
        placements=[
            _placement(FRAME, 0.25, 0.4, 0.2),
            _placement(SECOND_FRAME, 0.6, 0.45, 0.18),
            _placement(THIRD_FRAME, 0.85, 0.5, 0.1),
        ],
    )
    await ws.call(
        f"{DOMAIN}/place/placements",
        place_id=places["Terrasse"],
        placements=[_placement(THIRD_FRAME, 0.3, 0.5, 0.25), _placement(FRAME, 0.7, 0.5, 0.2)],
        wall_width_mm=2400,
    )
    await ws.call(f"{DOMAIN}/place/update", place_id=places["Terrasse"], order=1)
    # The panel draws every frame at its real size on the wall's scale and 0.1.7 stores it that
    # way (a frame setting that changes its shape refits every wall): do the same here.
    await ws.call(f"{DOMAIN}/frame/update", device_id=FRAME, mounting=0)
    return places
