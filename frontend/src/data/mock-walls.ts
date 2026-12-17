/** Pure helpers of the mock transport for walls, split from mock.ts. */
import type { BackgroundEntry, Place, Placement, Rotation, SleepState } from "../api/contract";
import { OWN_PHOTO_MM, wallScale } from "../views/wall/geometry";
import { ApiError } from "./transport";

/** A new wall like the backend makes it: its one scale from the start (an own photo's and the plain wall's too), with its frames when it comes with them. */
export function newPlace(place: Omit<Place, "placements"> & { placements?: Placement[] }, backgrounds: readonly BackgroundEntry[]): Place {
  const scale = wallScale(
    place,
    backgrounds.find((b) => b.id === place.background_id),
  );
  return { ...place, placements: place.placements ?? [], wall_width_mm: scale ?? OWN_PHOTO_MM };
}

/** The walls in the order of `ids`, a wall not listed after them; an unknown or repeated id changes nothing. */
export function reorderPlaces(places: Place[], ids: string[]): Place[] {
  if (new Set(ids).size !== ids.length || ids.some((id) => !places.some((p) => p.id === id))) throw new ApiError("Unknown place", "not_found");
  const sorted = [...places].sort((a, b) => a.order - b.order);
  const listed = ids.map((id) => sorted.find((p) => p.id === id)!);
  return [...listed, ...sorted.filter((p) => !ids.includes(p.id))].map((p, order) => ({ ...p, order }));
}

/** What the backend leaves when a wall is deleted: no rotation, plan or hold aims at it any more, and how many went. */
export function withoutPlaceTargets(placeId: string, rotations: Rotation[], sleep: SleepState): { rotations: Rotation[]; sleep: SleepState; counts: { rotations: number; sleep_plans: number } } {
  const keep = (x: { target_type: string; target_id: string | null }): boolean => !(x.target_type === "place" && x.target_id === placeId);
  const plans = sleep.plans.filter(keep);
  return {
    rotations: rotations.filter(keep),
    sleep: { ...sleep, plans, holds: sleep.holds.filter(keep) },
    counts: { rotations: rotations.length - rotations.filter(keep).length, sleep_plans: sleep.plans.length - plans.length },
  };
}
