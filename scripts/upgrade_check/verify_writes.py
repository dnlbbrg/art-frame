"""Use the upgraded data the way the panel does: save back, switch on and off, restore, move."""

from __future__ import annotations

from collections.abc import Awaitable, Sequence
from typing import Any

from ha_client import DOMAIN, Socket
from pictures import PICTURE_FIELDS, pictures
from report import check


async def refusals(attempts: Sequence[tuple[str, Awaitable[Any]]]) -> list[str]:
    """Run each attempt, return what Home Assistant refused as "label: reason"."""
    refused = []
    for label, call in attempts:
        try:
            await call
        except RuntimeError as err:
            refused.append(f"{label}: {err}"[:160])
    return refused


async def write_back(ws: Socket, boot: dict[str, Any]) -> None:
    """Save every slideshow, plan and wall as the panel sends it back, and toggle each one."""
    rotations = boot["rotations"]
    saves = [(r["id"], ws.call(f"{DOMAIN}/rotation/upsert", rotation=r)) for r in rotations]
    bad = await refusals(saves)
    check(not bad, f"all {len(rotations)} slideshows can be saved again as they are ({bad})")
    toggles = []
    for r in rotations:
        for enabled in (not r["enabled"], r["enabled"]):
            call = ws.call(f"{DOMAIN}/rotation/enable", rotation_id=r["id"], enabled=enabled)
            toggles.append((f"{r['id']} {enabled}", call))
    bad = await refusals(toggles)
    check(not bad, f"every slideshow can be switched off and on again ({bad})")
    plans = boot["sleep"]["plans"]
    bad = await refusals([(p["id"], ws.call(f"{DOMAIN}/sleep/plan_upsert", plan=p)) for p in plans])
    check(not bad, f"all {len(plans)} sleep plans can be saved again as they are ({bad})")
    toggles = []
    for p in plans:
        for enabled in (not p["enabled"], p["enabled"]):
            call = ws.call(f"{DOMAIN}/sleep/plan_enable", plan_id=p["id"], enabled=enabled)
            toggles.append((f"{p['id']} {enabled}", call))
    bad = await refusals(toggles)
    check(not bad, f"every sleep plan can be switched off and on again ({bad})")
    walls = []
    for place in boot["places"]:
        fields: dict[str, Any] = (
            {"wall_width_mm": place["wall_width_mm"]} if place["wall_width_set"] else {}
        )
        walls.append(
            (
                place["name"] or "overview",
                ws.call(
                    f"{DOMAIN}/place/placements",
                    place_id=place["id"],
                    placements=place["placements"],
                    **fields,
                ),
            )
        )
    bad = await refusals(walls)
    check(not bad, f"all {len(boot['places'])} walls can be saved again as they are ({bad})")


async def restore_and_trash(ws: Socket, was: dict[str, Any]) -> None:
    """Bring each trashed picture back, check it is whole, and trash it again."""
    trashed = [i for i, p in was.items() if p["view"] == "trash"]
    await ws.call(f"{DOMAIN}/library/restore", image_ids=trashed)
    back = await pictures(ws)
    kept = (*PICTURE_FIELDS, "recipe")
    changed = [i[:8] for i in trashed if any(back[i][k] != was[i][k] for k in kept)]
    check(
        all(back[i]["view"] == "all" for i in trashed) and not changed,
        f"{len(trashed)} trashed pictures come back with their title, tags and edit ({changed})",
    )
    await ws.call(f"{DOMAIN}/library/trash", image_ids=trashed)
    again = await pictures(ws)
    check(all(again[i]["view"] == "trash" for i in trashed), "and they can be trashed again")
