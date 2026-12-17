"""What goes with a frame the user removed: the rotations, sleep plans and holds that target it."""

from __future__ import annotations

from .runtime import ArtFrameRuntime


async def drop_frame_targets(rt: ArtFrameRuntime, device_id: str) -> dict[str, int]:
    """Remove every rotation, sleep plan, hold and nobody home entry of the frame; count what went.

    Only the user removing the device calls this. A frame missing from the account's list is
    no reason: an outage looks the same, so its settings stay until the device is deleted.
    Each removal tells the open panels through the scheduler's and the sleep manager's listeners.
    """
    scheduler = rt.scheduler
    sleep = scheduler.sleep
    rotations = [
        r.id for r in scheduler.rotations() if (r.target_type, r.target_id) == ("frame", device_id)
    ]
    plans = [p.id for p in sleep.plans() if (p.target_type, p.target_id) == ("frame", device_id)]
    for rotation_id in rotations:
        await scheduler.delete(rotation_id)
    for plan_id in plans:
        await sleep.delete_plan(plan_id)
    holds = await sleep.remove_holds(("frame", device_id))
    covered = sleep.nobody_home()[0]
    if device_id in covered:
        await sleep.set_nobody_home([d for d in covered if d != device_id])
    await sleep.take_kept(device_id)
    return {"rotations": len(rotations), "sleep_plans": len(plans), "holds": holds}
