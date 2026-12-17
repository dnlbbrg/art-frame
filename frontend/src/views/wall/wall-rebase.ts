import type { Placement } from "../../api/contract";

/** What an open draft last shared with the server: the placements, the photo and the wall's scale. */
export interface DraftBase {
  placements: Placement[];
  backgroundId: string;
  mm: number | null;
}

/** How the draft meets a place that changed under it: nothing to do, new placements, or start over on the server's place. */
export type Rebase = { kind: "same" } | { kind: "merge"; placements: Placement[] } | { kind: "reset" };

const EPSILON = 1e-6;

export function samePlacement(a: Placement | undefined, b: Placement | undefined): boolean {
  return !!a && !!b && a.device_id === b.device_id && Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON && Math.abs(a.width - b.width) < EPSILON && a.rotation === b.rotation;
}

export function samePlacements(a: readonly Placement[], b: readonly Placement[]): boolean {
  return a.length === b.length && a.every((p, i) => samePlacement(p, b[i]));
}

/** Two wall scales that differ by less than half a percent are the same wall (the store rounds the same way). */
function sameScale(a: number | null, b: number | null): boolean {
  return a === null || b === null ? a === b : Math.abs(a / b - 1) < 0.005;
}

/**
 * Meet a place that changed on the server while its draft is open (another browser, a refit after a new photo, a frame
 * discovered in Home Assistant). A new photo or a new scale moves every frame, so the server's place replaces the draft.
 * Otherwise this is a three way merge per frame: a frame touched in the draft keeps the draft's placement, every other
 * frame takes the server's (gone if it was removed there) and frames hung there meanwhile are added.
 * shortcut: a frame moved in both places keeps the draft's position, a pending removal in the draft wins over a move
 * there; revisit when the backend sends revisions.
 */
export function rebaseDraft(base: DraftBase, draft: readonly Placement[], remote: DraftBase): Rebase {
  if (remote.backgroundId !== base.backgroundId || !sameScale(remote.mm, base.mm)) return { kind: "reset" };
  if (samePlacements(remote.placements, base.placements)) return { kind: "same" };
  const was = new Map(base.placements.map((p) => [p.device_id, p]));
  const now = new Map(remote.placements.map((p) => [p.device_id, p]));
  const kept = draft.flatMap((p) => (!was.has(p.device_id) || !samePlacement(p, was.get(p.device_id)) ? [p] : now.has(p.device_id) ? [now.get(p.device_id)!] : []));
  const added = remote.placements.filter((p) => !was.has(p.device_id) && !draft.some((d) => d.device_id === p.device_id));
  return { kind: "merge", placements: [...kept, ...added] };
}
