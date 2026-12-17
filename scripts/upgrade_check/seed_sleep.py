"""Seed the sleep times: plans for the home, a place and single frames, and holds."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import aiohttp
from ha_client import DOMAIN, HA, Socket, device_ids
from seed_walls import FRAME, SECOND_FRAME, THIRD_FRAME

EVERY_DAY = list(range(7))


def plan(
    plan_id: str, name: str | None, target: tuple[str, str | None], **fields: Any
) -> dict[str, Any]:
    """Return a sleep plan as the 0.1.7 panel saves it."""
    return {
        "id": plan_id,
        "name": name,
        "origin_rotation_id": None,
        "target_type": target[0],
        "target_id": target[1],
        "windows": [],
        "enabled": True,
        **fields,
    }


def plans(places: dict[str, str]) -> list[dict[str, Any]]:
    """Return the plans: the whole home, a place, a frame with and one without an own plan."""
    return [
        plan(
            "night", "Night", ("home", None),
            windows=[{"days": EVERY_DAY, "start": "22:00", "end": "07:00"}],
        ),
        # Switched off: it must stay off.
        plan(
            "nap", "Nap", ("frame", SECOND_FRAME),
            windows=[{"days": [5, 6], "start": "13:00", "end": "15:00"}], enabled=False,
        ),
        plan(
            "siesta", "Siesta", ("place", places["Living room"]),
            windows=[{"days": [5, 6], "start": "14:00", "end": "16:30"}],
        ),
        # Two windows, one of them over midnight into Saturday.
        plan(
            "latefri", "Late Friday", ("frame", FRAME),
            windows=[
                {"days": [4], "start": "23:00", "end": "02:00"},
                {"days": [0, 1, 2, 3], "start": "13:00", "end": "14:00"},
            ],
        ),
    ]  # fmt: skip


async def call_action(
    session: aiohttp.ClientSession, access: str, action: str, body: dict[str, Any]
) -> None:
    """Call a Home Assistant action the way an automation does."""
    url = f"{HA}/api/services/{DOMAIN}/{action}"
    async with session.post(url, json=body, headers={"Authorization": f"Bearer {access}"}) as r:
        if r.status != 200:
            raise RuntimeError(f"{action} failed: {r.status} {await r.text()}")


async def seed_sleep(
    session: aiohttp.ClientSession, access: str, ws: Socket, places: dict[str, str]
) -> None:
    """Save the plans, then put the home away, one frame to sleep for days and one until woken."""
    for item in plans(places):
        await ws.call(f"{DOMAIN}/sleep/plan_upsert", plan=item)
    await ws.call(
        f"{DOMAIN}/sleep/away", until=(datetime.now(UTC) + timedelta(days=30)).isoformat()
    )
    devices = await device_ids(ws)
    until = (datetime.now(UTC) + timedelta(days=3)).isoformat()
    await call_action(session, access, "sleep", {"device_id": devices[THIRD_FRAME], "until": until})
    await call_action(session, access, "sleep", {"device_id": devices[SECOND_FRAME]})
