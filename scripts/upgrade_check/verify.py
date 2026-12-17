"""Phases verify upgraded and verify refused: the new version, and the old on new data."""

from __future__ import annotations

from datetime import UTC, datetime
import json
import re
from typing import Any

import aiohttp
from ha_client import (
    DOMAIN,
    HA,
    SECRET,
    TOKEN,
    Socket,
    entry_failed,
    entry_loaded,
    entry_of,
    panel_data,
    token_pair,
    wait_for,
    wait_up,
)
from paths import STATE
from pictures import image_hashes, pictures
from report import check, finish, ok
from semantics import check_windows_became_rules
from snapshot import background_hashes, check_surface, issue_ids, surface, survivors
from verify_writes import restore_and_trash, write_back


async def verify(expect: str) -> None:
    """Start from the saved login and run the checks of one expectation."""
    state = json.loads(STATE.read_text())
    async with aiohttp.ClientSession() as session:
        await wait_up(session)
        tokens = await token_pair(
            session, {"grant_type": "refresh_token", "refresh_token": state["refresh_token"]}
        )
        access = tokens["access_token"]
        ws = await Socket.open(session, access)
        if expect == "refused":
            await refused(session, ws, access)
        else:
            await upgraded(session, ws, access, state, expect == "returned")
    finish()


def pauses_that_ended(was: dict[str, Any]) -> dict[str, Any]:
    """Return what was saved with the pauses that ran out meanwhile removed: none is expected."""
    now = datetime.now(UTC)
    frames = {
        device: {**frame, "paused_until": None}
        if frame["paused_until"] and datetime.fromisoformat(frame["paused_until"]) <= now
        else frame
        for device, frame in was["frames"].items()
    }
    return {**was, "frames": frames}


def show_difference(part: str, was: Any, now: Any) -> None:
    """Print where two values of one part of the snapshot differ, down to the first level."""
    if was == now:
        return
    if isinstance(was, dict) and isinstance(now, dict):
        for key in sorted(set(was) | set(now), key=str):
            if was.get(key) != now.get(key):
                print(f"    {part}.{key} was: {json.dumps(was.get(key))[:500]}")
                print(f"    {part}.{key} now: {json.dumps(now.get(key))[:500]}")
    else:
        print(f"    {part} was: {json.dumps(was)[:500]}\n    {part} now: {json.dumps(now)[:500]}")


async def upgraded(
    session: aiohttp.ClientSession, ws: Socket, access: str, state: dict[str, Any], returned: bool
) -> None:
    """Check that the new version runs on the old data and nothing a person made is missing.

    ``returned`` is the second start after the refused downgrade: the first one saved slideshows
    again, which ends the pauses a manual send put on frames, so that state is the one expected.
    """
    await wait_for("the entry to load", lambda: entry_loaded(session, access))
    ok("the integration entry is loaded")
    boot = await wait_for("the panel data", lambda: panel_data(ws))
    now = survivors(boot)
    was = state["after_writes"] if returned else pauses_that_ended(state["survivors"])
    for part in was:
        check(now[part] == was[part], f"{part} survived: {json.dumps(was[part])[:100]}")
        show_difference(part, was[part], now[part])
    zone = (await ws.call("get_config"))["time_zone"]
    check_windows_became_rules(state["slideshows"], boot, zone, datetime.now(UTC))
    check(
        await pictures(ws) == state["pictures"],
        f"all {len(state['pictures'])} library pictures keep title, tags, edit and trash",
    )
    phases = sorted({d["phase"] for d in boot["deliveries"]})
    print(f"    the delivery that was on its way when 0.1.7 stopped is now: {', '.join(phases)}")
    hashes = await image_hashes(session, access, list(state["images"]))
    check(
        hashes == state["images"], f"all {len(hashes)} library pictures are byte for byte the same"
    )
    check(
        await background_hashes(session, access, boot) == state["backgrounds"],
        f"the {len(state['backgrounds'])} own wall photos are byte for byte the same",
    )
    check(
        boot["system"]["storage"]["path"] == state["library_path"],
        "the library is in the same folder",
    )
    check_surface(state["surface"], await surface(ws))
    await check_panel(session, ws)
    opened = set(await issue_ids(ws))
    check(
        opened <= set(state["issues"]),
        f"no repair issue is new ({sorted(opened - set(state['issues']))}; "
        f"0.1.7 itself had {state['issues']})",
    )
    if not returned:
        await write_back(ws, boot)
        await restore_and_trash(ws, state["pictures"])
        after = survivors(await ws.call(f"{DOMAIN}/bootstrap"))
        unpaused = {k: {**f, "paused_until": None} for k, f in was["frames"].items()}
        check(
            after == {**was, "frames": unpaused},
            "saving, switching and restoring change nothing else (a save ends a pause)",
        )
        for part in was:
            show_difference(part, {**was, "frames": unpaused}[part], after[part])
        STATE.write_text(json.dumps({**state, "after_writes": after}, indent=2))
        was = after
    await use_upgraded(session, access)
    reloaded = survivors(await wait_for("the panel data", lambda: panel_data(ws)))
    check(reloaded == was, "the data is the same after the reload")


async def use_upgraded(session: aiohttp.ClientSession, access: str) -> None:
    """Download the diagnostics, run the library tidy check and reload the entry."""
    headers = {"Authorization": f"Bearer {access}"}
    entry_id = (await entry_of(session, access))["entry_id"]
    async with session.get(f"{HA}/api/diagnostics/config_entry/{entry_id}", headers=headers) as r:
        report = await r.text()
    check(r.status == 200, f"the diagnostics download works ({len(report)} bytes)")
    check(TOKEN not in report and SECRET not in report, "the diagnostics hold no token or secret")
    url = f"{HA}/api/services/{DOMAIN}/tidy_library?return_response"
    async with session.post(url, json={"action": "check"}, headers=headers) as r:
        answer = await r.json()
    check(r.status == 200, f"the library tidy check runs on the old library ({answer})"[:200])
    url = f"{HA}/api/config/config_entries/entry/{entry_id}/reload"
    async with session.post(url, headers=headers) as r:
        check(r.status == 200, "the entry reloads")
    await wait_for("the entry to load again", lambda: entry_loaded(session, access))
    ok("the entry is loaded again after the reload")


async def check_panel(session: aiohttp.ClientSession, ws: Socket) -> None:
    """Fetch the panel module the way a browser does (no login) and every chunk it imports."""
    panels = await ws.call("get_panels")
    config = panels["artframe-studio"]["config"]["_panel_custom"]
    check(config["name"] == "artframe-studio-panel", "the sidebar panel is registered")
    url = f"{HA}{config['module_url']}"
    async with session.get(url) as reply:
        source = await reply.text()
        check(
            reply.status == 200 and "javascript" in reply.content_type,
            f"the panel module is served as JavaScript ({len(source)} bytes)",
        )
    check("artframe-studio-panel" in source, "the panel module defines its element")
    base = url.split("?", 1)[0].rsplit("/", 1)[0]
    chunks = sorted(set(re.findall(r"\./chunks/[\w.-]+\.js", source)))
    for chunk in chunks:
        async with session.get(f"{base}/{chunk[2:]}") as reply:
            check(reply.status == 200, f"the lazy chunk {chunk} is served")
    check(bool(chunks), f"the panel imports {len(chunks)} lazy chunks")


async def refused(session: aiohttp.ClientSession, ws: Socket, access: str) -> None:
    """Check that the old version on newer data stops with a repair and the panel stays usable."""
    state = await wait_for("the entry to fail", lambda: entry_failed(session, access), 180)
    check(state == "setup_error", f"the old version does not set the entry up (state {state})")
    issues = [i for i in (await ws.call("repairs/list_issues"))["issues"] if i["domain"] == DOMAIN]
    check(
        any(i["issue_id"] == "store_too_new" for i in issues),
        "it names the reason as the repair 'store_too_new'",
    )
    boot = await ws.call(f"{DOMAIN}/bootstrap")
    check(not boot["configured"], "the panel shows the not configured state, not an error")
