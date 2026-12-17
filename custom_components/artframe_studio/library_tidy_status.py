"""What the tidy keeps in its store and how it reads as a TidyStatus (the panel's contract).

Pure shaping of one dict: the store holds ``state``, ``phase``, ``done``, ``total``, the plan
(per picture items and duplicate groups) and the progress of a run. Nothing here touches a
picture except to read it for the wire.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import TYPE_CHECKING, Any

from . import wire
from .library_errors import LibraryError

if TYPE_CHECKING:
    from datetime import datetime

    from .library import Library

type Data = dict[str, Any]

TITLES_SHOWN = 5  # a plan names this many title changes, the summary counts all of them


def fresh_progress() -> Data:
    """Return the progress of a run that has not started."""
    return {"merged": [], "encoded": [], "titled": [], "held": [], "failed": []}


def fresh_plan(made_at: str, language: str) -> Data:
    """Return an empty plan; ``groups`` stays None until the duplicate phase made them."""
    return {"made_at": made_at, "language": language, "items": {}, "groups": None, "summary": None}


def fresh_data() -> Data:
    """Return what the store holds before any run."""
    return {
        "state": "idle",
        "phase": None,
        "done": 0,
        "total": 0,
        "started_at": None,
        "finished_at": None,
        "error": None,
        "plan": None,
        "progress": fresh_progress(),
        "result": None,
    }


def item_of(plan: Data, image_id: str, sha256: str) -> Data:
    """Return the plan's record of one picture, made on first use."""
    item: Data = plan["items"].setdefault(
        image_id,
        {
            "sha256": sha256,
            "action": "keep",
            "bytes_before": 0,
            "bytes_after": 0,
            "title_before": None,
            "title_after": None,
        },
    )
    return item


def live_groups(plan: Data | None, library: Library) -> list[Data]:
    """Return the plan's duplicate groups as they stand: live pictures, no pair kept apart.

    A person's "keep apart" and a merge made meanwhile both take pictures out of a group; a group
    that keeps nothing to merge is dropped.
    """
    kept: list[Data] = []
    for group in (plan or {}).get("groups") or []:
        try:
            if library.image(group["keeper"]).trashed_at is not None:
                continue
            others = [
                i
                for i in group["others"]
                if library.image(i).trashed_at is None
                and not library.kept_apart(group["keeper"], i)
            ]
        except LibraryError:
            continue
        if others:
            kept.append({**group, "others": others})
    return kept


def summary(data: Data, library: Library, *, applied: bool) -> Data:
    """Return the TidySummary of the plan (a preview) or of the run that was applied."""
    plan, progress = data["plan"], data["progress"]
    items = plan["items"].values()
    groups = live_groups(plan, library) if not applied else plan["groups"] or []
    merged = progress["merged"] if applied else [i for g in groups for i in g["others"]]
    return {
        "pictures": len(plan["items"]),
        "bytes_before": sum(i["bytes_before"] for i in items),
        "bytes_after": sum(i["bytes_after"] for i in items),
        "smaller": sum(1 for i in items if i["action"] == "reencode"),
        "titled": len(progress["titled"])
        if applied
        else sum(1 for i in items if i["title_after"] is not None),
        "groups": sum(1 for g in groups if set(g["others"]) & set(merged))
        if applied
        else len(groups),
        "merged": len(merged),
        "held": len(progress["held"]),
        "failed": len(progress["failed"]),
    }


def _created(library: Library, image_id: str) -> datetime | None:
    try:
        return library.image(image_id).created_at
    except LibraryError:
        return None


def _plan_view(data: Data, library: Library, sign: wire.Signer) -> Data | None:
    plan = data["plan"]
    if plan is None:
        return None
    changed = {i: v for i, v in plan["items"].items() if v["title_after"] is not None}
    # Library order: newest first.
    created = {i: _created(library, i) for i in changed}
    ordered = sorted(
        (i for i in changed if created[i]), key=lambda i: (created[i], i), reverse=True
    )
    return {
        "made_at": plan["made_at"],
        "summary": plan["summary"] or summary(data, library, applied=False),
        "titles": [
            {
                "image_id": i,
                "before": changed[i]["title_before"],
                "after": changed[i]["title_after"],
            }
            for i in ordered[:TITLES_SHOWN]
        ],
        "groups": [
            {
                "keeper": wire.image_entry(library.image(g["keeper"]), sign),
                "others": [wire.image_entry(library.image(i), sign) for i in g["others"]],
                "distance": g["distance"],
            }
            for g in live_groups(plan, library)
        ],
    }


def status_of(data: Data, library: Library, sign: Callable[[str], str]) -> Data:
    """Return the TidyStatus the websocket command, the live event and the service answer."""
    return {
        "state": data["state"],
        "phase": data["phase"],
        "done": data["done"],
        "total": data["total"],
        "started_at": data["started_at"],
        "finished_at": data["finished_at"],
        "error": data["error"],
        "pending": library.tidy_pending(),
        "plan": _plan_view(data, library, sign),
        "result": data["result"],
    }
