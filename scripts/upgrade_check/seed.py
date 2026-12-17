"""Phase seed: onboard Home Assistant on the old version and create what a used install holds."""

from __future__ import annotations

import json
import os

import aiohttp
from ha_client import (
    DOMAIN,
    Socket,
    add_account,
    device_ids,
    entry_loaded,
    onboard,
    panel_data,
    wait_for,
    wait_up,
)
from paths import STATE
from pictures import image_hashes, pictures
from report import check, finish, ok
from seed_library import seed_library
from seed_sleep import seed_sleep
from seed_slideshows import seed_slideshows, start_with_quiet_hours
from seed_walls import FRAME, THIRD_FRAME, seed_frames, seed_walls
from snapshot import background_hashes, issue_ids, surface, survivors


async def both_paused(ws: Socket) -> str | None:
    """Return when the slideshows of the two frames that got a manual send are paused until."""
    frames = {f["info"]["device_id"]: f for f in (await ws.call(f"{DOMAIN}/bootstrap"))["frames"]}
    until = [(frames[d].get("schedule_paused") or {}).get("until") for d in (FRAME, THIRD_FRAME)]
    return ", ".join(str(u) for u in until) if all(until) else None


async def seed() -> None:
    """Onboard, add the account and create what a used installation holds."""
    async with aiohttp.ClientSession() as session:
        await wait_up(session)
        tokens = await onboard(session, os.environ.get("HA_LANGUAGE", "en"))
        access = tokens["access_token"]
        await add_account(session, access)
        ok("the account was added through the config flow")
        await wait_for("the entry", lambda: entry_loaded(session, access))
        ws = await Socket.open(session, access)
        boot = await wait_for("the panel data", lambda: panel_data(ws))
        library = await seed_library(session, access, ws)
        ok(f"{len(library.everything)} pictures are in the library, {len(library.trashed)} trashed")
        await seed_frames(ws)
        await ws.call(f"{DOMAIN}/usage/set_share", share=3000)
        places = await seed_walls(session, access, ws, boot["backgrounds"][0]["id"])
        sent = await seed_slideshows(ws, library, places)
        devices = await device_ids(ws)
        await start_with_quiet_hours(session, access, devices[THIRD_FRAME], library)
        # The fake cloud never confirms these sends: they are still on the way when Home
        # Assistant stops. The scheduler notices a manual send at its next tick and pauses the
        # slideshows of that frame until their next window.
        await ws.call(f"{DOMAIN}/send", image_ids=[library.landscape[0]], targets=[FRAME])
        await ws.call(f"{DOMAIN}/send", image_ids=[library.portrait[0]], targets=[THIRD_FRAME])
        paused = await wait_for("the pause after a manual send", lambda: both_paused(ws), 200)
        ok(f"a manual send paused its frame's slideshows ({paused})")
        phases = sorted(d["phase"] for d in (await ws.call(f"{DOMAIN}/bootstrap"))["deliveries"])
        check(bool(phases), f"a delivery is recorded (phase {', '.join(phases)})")
        await seed_sleep(session, access, ws, places)
        boot = await ws.call(f"{DOMAIN}/bootstrap")
        check(boot["configured"], "the old version is set up with its data")
        STATE.write_text(
            json.dumps(
                {
                    "refresh_token": tokens["refresh_token"],
                    "images": await image_hashes(session, access, library.everything),
                    "pictures": await pictures(ws),
                    "survivors": survivors(boot),
                    "surface": await surface(ws),
                    "library_path": boot["system"]["storage"]["path"],
                    "backgrounds": await background_hashes(session, access, boot),
                    "slideshows": sent,
                    "issues": await issue_ids(ws),
                    "language": os.environ.get("HA_LANGUAGE", "en"),
                },
                indent=2,
            )
        )
    finish()
