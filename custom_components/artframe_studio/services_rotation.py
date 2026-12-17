"""The start_rotation action: one rotation per frame and place, the existing one is changed."""

from __future__ import annotations

from dataclasses import replace
from typing import TYPE_CHECKING, Any

from .models_schedule import Rotation, SleepPlan
from .repairs import async_raise_deprecated_quiet_hours

if TYPE_CHECKING:
    from homeassistant.core import ServiceCall

    from .runtime import ArtFrameRuntime

type Wanted = tuple[str, str]


def _existing(runtime: ArtFrameRuntime, target_type: str, target_id: str) -> Rotation | None:
    """Return the rotation the entities and the panel already keep for this target."""
    scheduler = runtime.scheduler
    if target_type == "frame":
        return scheduler.rotation_for_frame(target_id)
    return next(
        (r for r in scheduler.rotations() if r.target_type == "place" and r.target_id == target_id),
        None,
    )


def _rotation_for(call: ServiceCall, existing: Rotation | None, target: Wanted) -> Rotation:
    album_id = call.data["album_id"]
    changes: dict[str, Any] = {
        "album_id": album_id,
        "album_ids": [album_id],
        "interval_minutes": call.data["interval_minutes"],
        # A rule album would override the requested one.
        "rules": [],
        "outside": "hold",
        "order": call.data["order"],
        "source": "albums",
        "mode": "rotate",
        "enabled": True,
    }
    if existing is not None:
        # A second rotation beside the frame's own setting would stay inert, beside another
        # rotation it would run a second timer: the existing one is changed, name and
        # conditions stay.
        return replace(existing, **changes)
    target_type, target_id = target
    return Rotation(
        id=f"{target_type}:{target_id}",
        target_type=target_type,  # type: ignore[arg-type]
        target_id=target_id,
        **changes,
    )


async def async_start_rotations(
    call: ServiceCall, runtime: ArtFrameRuntime, wanted: list[Wanted]
) -> list[str]:
    """Store a running rotation for each target and return their ids."""
    scheduler = runtime.scheduler
    before = {r.id: r for r in scheduler.rotations()}
    stored: list[Rotation] = []
    try:
        for target in wanted:
            rotation = _rotation_for(call, _existing(runtime, *target), target)
            await scheduler.upsert(rotation)
            stored.append(rotation)
    except Exception:
        # All or nothing: undo the rotations this call already stored.
        # shortcut: restoring a replaced rotation goes through the budget check again and
        # can fail when the share shrank meanwhile, upgrade to one scheduler call that
        # checks and stores all rotations together.
        for rotation in reversed(stored):
            if rotation.id in before:
                await scheduler.upsert(before[rotation.id])
            else:
                await scheduler.delete(rotation.id)
        raise
    if "quiet_hours_start" in call.data:
        await _quiet_hours_as_plans(call, runtime, stored)
    return [r.id for r in stored]


async def _quiet_hours_as_plans(
    call: ServiceCall, runtime: ArtFrameRuntime, rotations: list[Rotation]
) -> None:
    """Keep the deprecated quiet_hours fields working: they become the target's own plan.

    The plan id follows the target, never the rotation id, so a plan an earlier call or the
    migration made is changed and not doubled. Equal times were inert before, so they
    create no plan and remove an existing one.
    """
    start, end = call.data["quiet_hours_start"], call.data["quiet_hours_end"]
    sleep = runtime.scheduler.sleep
    for rotation in rotations:
        plan_id = f"quiet_{rotation.target_type}:{rotation.target_id}"
        if start == end:
            await sleep.delete_plan(plan_id)
            continue
        await sleep.upsert_plan(
            SleepPlan(
                id=plan_id,
                name=None,
                origin_rotation_id=rotation.id,
                target_type=rotation.target_type,
                target_id=rotation.target_id,
                windows=[{"days": list(range(7)), "start": start, "end": end}],
            )
        )
    async_raise_deprecated_quiet_hours(call.hass)
