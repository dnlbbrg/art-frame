"""What a person would notice missing after the upgrade, and what automations use."""

from __future__ import annotations

import hashlib
from typing import Any

import aiohttp
from ha_client import DOMAIN, HA, Socket
from report import check

FRAME_INFO = (
    "name", "mat_percent", "mounting", "contain_background", "size_class", "frame_color",
    "size_class_set", "frame_color_set",
)  # fmt: skip
ROTATION_FIELDS = (
    "target_type", "target_id", "album_ids", "interval_minutes", "order", "enabled", "name",
    "mode", "source", "replaces_place",
)  # fmt: skip
PLACE_FIELDS = (
    "name", "background_id", "order", "default_name", "wall_width_mm", "wall_width_set",
    "free_areas_fit",
)  # fmt: skip
BACKGROUND_FIELDS = ("name", "shipped", "width_mm", "free_areas", "crop", "measure")


def survivors(boot: dict[str, Any]) -> dict[str, Any]:
    """Return what a person would notice missing, as both versions send it in the bootstrap."""
    return {
        "frames": {
            f["info"]["device_id"]: {k: f["info"].get(k) for k in FRAME_INFO}
            | {"paused_until": (f.get("schedule_paused") or {}).get("until")}
            for f in boot["frames"]
        },
        "albums": {
            a["id"]: {"name": a["name"], "image_ids": sorted(a["image_ids"])}
            for a in boot["albums"]
        },
        "places": {
            p["id"]: {k: p.get(k) for k in PLACE_FIELDS}
            | {
                "placements": sorted(
                    [[m["device_id"], m["x"], m["y"], m["width"]] for m in p["placements"]]
                )
            }
            for p in boot["places"]
        },
        "backgrounds": {
            b["id"]: {k: b.get(k) for k in BACKGROUND_FIELDS} for b in boot["backgrounds"]
        },
        "rotations": {r["id"]: {k: r.get(k) for k in ROTATION_FIELDS} for r in boot["rotations"]},
        "sleep_plans": {
            p["id"]: {
                key: p[key]
                for key in ("name", "origin_rotation_id", "target_type", "target_id", "windows")
            }
            | {"enabled": p["enabled"]}
            for p in boot["sleep"]["plans"]
        },
        "sleep_holds": sorted(
            (
                [h["target_type"], h["target_id"], h["source"], h["until"]]
                for h in boot["sleep"]["holds"]
            ),
            key=str,
        ),
        "dead_rotations": {
            f["device_id"]: sorted(f["dead_rotation_ids"]) for f in boot["sleep"]["frames"]
        },
        "deliveries": {d["id"]: [d["device_id"], d["image_id"]] for d in boot["deliveries"]},
        "share": boot["usage"]["share"],
    }


async def surface(ws: Socket) -> dict[str, Any]:
    """Return what automations and dashboards depend on: services, entities, triggers."""
    services = (await ws.call("get_services")).get(DOMAIN, {})
    entities = {
        e["entity_id"]: e["unique_id"]
        for e in await ws.call("config/entity_registry/list")
        if e["platform"] == DOMAIN
    }
    devices = {
        d["id"]: sorted(i[1] for i in d["identifiers"] if i[0] == DOMAIN)
        for d in await ws.call("config/device_registry/list")
        if any(i[0] == DOMAIN for i in d["identifiers"])
    }
    triggers = {
        device: sorted(
            t["type"] for t in await ws.call("device_automation/trigger/list", device_id=device)
        )
        for device in devices
    }
    states = {
        s["entity_id"]: {
            "available": s["state"] != "unavailable",
            "event_types": s["attributes"].get("event_types", []),
        }
        for s in await ws.call("get_states")
        if s["entity_id"] in entities
    }
    return {
        "services": {
            name: {f: bool(v.get("required")) for f, v in (spec.get("fields") or {}).items()}
            for name, spec in services.items()
        },
        "entities": entities,
        "devices": devices,
        "triggers": triggers,
        "states": states,
    }


def check_surface(was: dict[str, Any], now: dict[str, Any]) -> None:
    """Check that nothing an automation calls or reads is gone or asks for more."""
    moved = {e for e, unique_id in was["entities"].items() if now["entities"].get(e) != unique_id}
    check(not moved, f"the {len(was['entities'])} entities keep their id ({sorted(moved)})")
    new = sorted(set(now["entities"]) - set(was["entities"]))
    print(f"    new entities (fine): {', '.join(new) or 'none'}")
    check(
        now["devices"] == was["devices"], f"the {len(was['devices'])} devices keep their identity"
    )
    gone = sorted(set(was["services"]) - set(now["services"]))
    check(not gone, f"all {len(was['services'])} services still exist (missing: {gone})")
    lost = {
        f"{name}.{field}"
        for name, fields in was["services"].items()
        for field in set(fields) - set(now["services"].get(name, {}))
    }
    check(not lost, f"no service lost a field (lost: {sorted(lost)})")
    # A service that is new has no callers yet; an old one must not ask for more than it did.
    required = {
        f"{name}.{field}"
        for name, fields in now["services"].items()
        if name in was["services"]
        for field, needed in fields.items()
        if needed and not was["services"][name].get(field, False)
    }
    check(not required, f"no service needs a field it did not need before ({sorted(required)})")
    check(
        all(set(t) <= set(now["triggers"].get(d, [])) for d, t in was["triggers"].items()),
        "every device trigger type is still offered",
    )
    went = [
        e
        for e, st in was["states"].items()
        if st["available"] and not now["states"].get(e, {}).get("available")
    ]
    check(not went, f"no entity that was available is unavailable now ({went})")
    types = all(
        set(st["event_types"]) <= set(now["states"].get(e, {}).get("event_types", []))
        for e, st in was["states"].items()
    )
    check(types, "every event entity still fires the event types it fired")


async def issue_ids(ws: Socket) -> list[str]:
    """Return the repair issues of the integration that are open."""
    issues = (await ws.call("repairs/list_issues"))["issues"]
    return sorted(i["issue_id"] for i in issues if i["domain"] == DOMAIN)


async def background_hashes(
    session: aiohttp.ClientSession, access: str, boot: dict[str, Any]
) -> dict[str, str]:
    """Return the sha256 of each own wall photo as it is served, by background id."""
    headers = {"Authorization": f"Bearer {access}"}
    hashes = {}
    for background in boot["backgrounds"]:
        if not background.get("own"):
            continue
        async with session.get(f"{HA}{background['url']}", headers=headers) as r:
            check(r.status == 200, f"the wall photo {background['id'][:8]} is served")
            hashes[background["id"]] = hashlib.sha256(await r.read()).hexdigest()
    return hashes
