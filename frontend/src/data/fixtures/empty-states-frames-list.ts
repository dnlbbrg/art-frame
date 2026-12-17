/**
 * Fixtures of the frames page's empty and error states. Every name here is invented.
 * The household without a frame is `rescanNone` (es8-backend); the library that does not load is a lab act and a test rig.
 */
import type { FrameEntry } from "../../api/contract";
import type { MockData } from "../fixtures";
import { housetidy } from "./house";

/** A frame that checked in just now: online, a full enough battery, no temporary show. */
const calm = (f: FrameEntry, nowMs: number): FrameEntry => ({
  ...f,
  temporary: null,
  schedule_paused: null,
  status: f.status && { ...f.status, online: true, battery: 80, observed_at: new Date(nowMs).toISOString() },
});

/** The frames of the household, no job running (a running job would be the card's state). */
const withFrames = (data: MockData, frames: FrameEntry[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, frames, deliveries: [] } });

/** Every frame stopped reporting: they keep their last image. */
export const framesAllOffline = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withFrames(
    data,
    data.bootstrap.frames.map((f) => ({ ...f, next_change: null, status: f.status && { ...f.status, online: false } })),
  );
};

/** The first frame is connected, has a low battery and never reported an image, the others keep theirs (B4b). */
export const framesNoImage = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withFrames(
    data,
    data.bootstrap.frames.map((f, i) =>
      i === 0
        ? { ...calm(f, nowMs), current_url: null, current_title: null, current_image_id: null, avg_color: null, status: f.status && { ...calm(f, nowMs).status!, battery: 12, reported: null } }
        : calm(f, nowMs),
    ),
  );
};

/** Every frame online and no schedule runs: nothing is announced for later. */
export const framesNoSchedule = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f) => ({ ...calm(f, nowMs), next_change: null, reported_may_lag: false }));
  return { ...data, bootstrap: { ...data.bootstrap, frames, rotations: [], deliveries: [] } };
};

/** The same quiet household with its rooms: every room reads "Ohne Diashow". */
export const housenoschedule = (nowMs: number, base: () => MockData): MockData => framesNoSchedule(nowMs, () => housetidy(nowMs, base));
