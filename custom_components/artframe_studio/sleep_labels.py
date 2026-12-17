"""How a sleep plan is named for its switch, like the panel names the plan."""

from __future__ import annotations

from typing import TYPE_CHECKING

from .models_schedule import SleepPlan

if TYPE_CHECKING:
    from .runtime import ArtFrameRuntime

# The translation key of the switch name and its placeholders.
type PlanLabel = tuple[str, dict[str, str]]


async def plan_label(runtime: ArtFrameRuntime, plan: SleepPlan) -> PlanLabel:
    """Return the plan's own name, else the rotation a migrated plan came from, else its scope.

    The fixed words ("Sleep time from ...", "all frames") are translated by the key.
    """
    if plan.name:
        return "sleep_plan", {"name": plan.name}
    if plan.origin_rotation_id:
        rotations = runtime.scheduler.rotations()
        origin = next((r for r in rotations if r.id == plan.origin_rotation_id), None)
        if origin is not None and origin.name:
            return "sleep_plan_migrated", {"name": origin.name}
    if plan.target_type == "home":
        return "sleep_plan_home", {}
    if plan.target_type == "place":
        place = next((p for p in await runtime.places.list() if p.id == plan.target_id), None)
        name = place.name if place else None
    else:
        name = next(
            (h.frame.name for h in runtime.handles() if h.frame.device_id == plan.target_id), None
        )
    return ("sleep_plan", {"name": name}) if name else ("sleep_plan_unnamed", {})
