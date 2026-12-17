"""Seed the slideshows of every kind 0.1.7 could store, and the service call with quiet hours."""

from __future__ import annotations

from typing import Any

import aiohttp
from ha_client import DOMAIN, Socket
from seed_library import Library
from seed_sleep import call_action
from seed_walls import FRAME, SECOND_FRAME, THIRD_FRAME

EVERY_DAY = list(range(7))


def rotation(
    rotation_id: str, target: tuple[str, str], albums: list[str], **fields: Any
) -> dict[str, Any]:
    """Return a rotation as the 0.1.7 panel saves it, with the defaults of a plain slideshow."""
    return {
        "id": rotation_id,
        "target_type": target[0],
        "target_id": target[1],
        "album_id": albums[0] if albums else "",
        "album_ids": albums,
        "interval_minutes": 180,
        "windows": [],
        "order": "shuffle",
        "enabled": True,
        "source": "albums",
        "mode": "rotate",
        **fields,
    }


def slideshows(library: Library, places: dict[str, str]) -> list[dict[str, Any]]:
    """Return one slideshow per mode of 0.1.7 (all of its sources, orders, windows and kinds)."""
    morning, evening = library.albums["Morning"], library.albums["Evening"]
    weekdays = {"days": [0, 1, 2, 3, 4], "start": "08:00", "end": "22:00"}
    return [
        # Weekday window, one change a day, in order: the frame's own setting.
        rotation(
            "slideshow1",
            ("frame", FRAME),
            [morning],
            interval_minutes=1440,
            windows=[weekdays],
            order="sequential",
            name="Weekday slideshow",
            replaces_place=True,
        ),
        # Switched off, runs only while an entity is on.
        rotation(
            "slideshow2",
            ("frame", SECOND_FRAME),
            [evening],
            interval_minutes=720,
            enabled=False,
            name="Guests",
            only_when="binary_sensor.guest_mode",
        ),
        # Several frames on one slideshow: the whole place, two albums, every 3 hours.
        rotation(
            "wholeroom",
            ("place", places["Living room"]),
            [morning, evening],
            name="Whole room",
        ),
        # Daily times: two windows a day, the evening one draws from another album.
        rotation(
            "daytimes",
            ("frame", THIRD_FRAME),
            [morning],
            interval_minutes=120,
            windows=[
                {"days": EVERY_DAY, "start": "07:00", "end": "09:00"},
                {"days": EVERY_DAY, "start": "17:00", "end": "22:00", "album_id": evening},
            ],
            name="Mornings and evenings",
        ),
        # A window over midnight on two nights, the whole library, an unpadded hour.
        rotation(
            "nights",
            ("frame", THIRD_FRAME),
            [],
            source="library",
            interval_minutes=240,
            windows=[{"days": [4, 5], "start": "22:00", "end": "6:00"}],
            name="Weekend nights",
        ),
        # Static: stored, never run, the frame keeps its picture.
        rotation(
            "still",
            ("frame", SECOND_FRAME),
            [evening],
            mode="static",
            interval_minutes=60,
            name="Keep this",
        ),
        # The frame's own pictures, in order, a window with unpadded times.
        rotation(
            "ownpics",
            ("frame", SECOND_FRAME),
            [],
            source="frame",
            order="sequential",
            interval_minutes=240,
            windows=[{"days": EVERY_DAY, "start": "8:30", "end": "20:00"}],
            name="Pictures on the frame",
        ),
    ]


async def seed_slideshows(
    ws: Socket, library: Library, places: dict[str, str]
) -> list[dict[str, Any]]:
    """Save every slideshow through the websocket command of the panel; return what was sent."""
    sent = slideshows(library, places)
    for item in sent:
        await ws.call(f"{DOMAIN}/rotation/upsert", rotation=item)
    return sent


async def start_with_quiet_hours(
    session: aiohttp.ClientSession, access: str, device: str, library: Library
) -> None:
    """Call the 0.1.7 action an automation uses: it makes a slideshow and a plan of quiet hours."""
    body = {
        "device_id": device,
        "album_id": library.albums["Hochformat"],
        "interval_minutes": 360,
        "order": "sequential",
        "quiet_hours_start": "23:30",
        "quiet_hours_end": "06:30",
    }
    await call_action(session, access, "start_rotation", body)
