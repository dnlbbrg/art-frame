/** The next change of the frames, with sleep taken out: the line "Als Nächstes" of the page and the empty day sentence. */
import type { Place, Rotation, RotationSource, SleepPlan, SleepState } from "../../api/contract";
import { nextRun, targetFrameIds } from "./logic";
import { t } from "../../i18n";
import "../frames/shows-strings";
import "./strings";
import { planSpansOn, sleepMode } from "./sleep-logic";

/**
 * The next change of a rotation on one frame, with sleep taken out: by the dates of its spans, so a rule every second
 * week or one that starts only next month is found on its own day (`nextRun`).
 */
export function nextChangeFor(r: Rotation, deviceId: string, now: Date, plans: SleepPlan[], places: Place[]): { at: Date; albumId: string } | null {
  return nextRun(r, now, (day) => planSpansOn(plans, deviceId, places, day));
}

export interface NextGroup {
  /** What the pictures come from; only an albums source names an album, the others carry "". */
  source: RotationSource;
  albumId: string;
  deviceIds: string[];
}

/** The next change of any frame, the frames due at that minute grouped by the album that changes them. Null while away or on hold. */
export function nextChanges(rotations: Rotation[], places: Place[], sleep: SleepState, now: Date): { at: Date; groups: NextGroup[] } | null {
  if (sleepMode(sleep, now) === "away" || sleepMode(sleep, now) === "hold") return null;
  const hits = rotations.flatMap((r) =>
    // a wall leaves out the frames that have an own setting, like the backend
    targetFrameIds(r, places, rotations).flatMap((deviceId) => {
      const next = nextChangeFor(r, deviceId, now, sleep.plans, places);
      // a window of a library or frame slideshow can hold the album id the editor left over: the source decides
      const source: RotationSource = r.source === "library" || r.source === "frame" ? r.source : "albums";
      return next ? [{ ...next, albumId: source === "albums" ? next.albumId : "", source, deviceId }] : [];
    }),
  );
  if (hits.length === 0) return null;
  const at = Math.min(...hits.map((h) => h.at.getTime()));
  const groups: NextGroup[] = [];
  for (const h of hits.filter((x) => x.at.getTime() === at)) {
    const group = groups.find((g) => g.source === h.source && g.albumId === h.albumId);
    // two slideshows can fire on one frame in the same minute: the frame is named once
    if (group) {
      if (!group.deviceIds.includes(h.deviceId)) group.deviceIds.push(h.deviceId);
    } else groups.push({ source: h.source, albumId: h.albumId, deviceIds: [h.deviceId] });
  }
  return { at: new Date(at), groups };
}

/**
 * One group of the line as text, "Sofa und Flur aus Natur": the album of an albums source, the library by name; a frame
 * source or an album that is gone names no source, so the line never ends in "aus".
 */
export function nextWho(group: NextGroup, frames: string, albumName: string | undefined): string {
  const from = group.source === "library" ? t("shows.src.library") : group.source === "albums" ? albumName : undefined;
  return from ? t("sched.sleep.nextWho", { frames, album: from }) : frames;
}
