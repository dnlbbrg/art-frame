"""What goes with a deleted place: the rotations, sleep plans and holds that target it."""

from __future__ import annotations

from .runtime import ArtFrameRuntime


async def drop_place_targets(rt: ArtFrameRuntime, place_id: str) -> dict[str, int]:
    """Remove every rotation, sleep plan and hold aimed at the place and count what went.

    Left behind they would aim at nothing: the rotation stays on, drives no frame and still
    reserves daily request budget. Each removal tells the open panels through the scheduler's
    and the sleep manager's own listeners.
    """
    scheduler = rt.scheduler
    rotations = [
        r.id for r in scheduler.rotations() if _aims_at(r.target_type, r.target_id, place_id)
    ]
    plans = [
        p.id for p in scheduler.sleep.plans() if _aims_at(p.target_type, p.target_id, place_id)
    ]
    for rotation_id in rotations:
        await scheduler.delete(rotation_id)
    for plan_id in plans:
        await scheduler.sleep.delete_plan(plan_id)
    await scheduler.sleep.remove_holds(("place", place_id))
    return {"rotations": len(rotations), "sleep_plans": len(plans)}


def _aims_at(target_type: str, target_id: str | None, place_id: str) -> bool:
    return target_type == "place" and target_id == place_id
