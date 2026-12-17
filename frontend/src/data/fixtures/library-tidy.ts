/** The library tidy: pictures still to tidy, a run that stopped for lack of space, a run that left pictures held and a library that is tidy. */
import type { ImageEntry, TidyStatus } from "../../api/contract";
import type { MockData } from "../fixtures";
import { tidyIdle, tidyPlanOf } from "../mock-tidy";

const live = (data: MockData): number => data.images.filter((i) => !i.trashed_at).length;
const withTidy = (data: MockData, tidy: TidyStatus): MockData => ({ ...data, tidy });

/** A smaller copy of a picture, as an import from a frame or a resize leaves it: the same picture, fewer pixels, a day older per step. */
const copyOf = (image: ImageEntry, n: number, source: ImageEntry["source"]): ImageEntry => ({
  ...image,
  id: `${image.id}-copy-${n}`,
  sha256: `copy${n}${image.sha256.slice(5)}`,
  source,
  protected: false,
  albums: [],
  origins: [],
  width: Math.round(image.width / (n + 1)),
  height: Math.round(image.height / (n + 1)),
  created_at: new Date(Date.parse(image.created_at) - n * 86_400_000).toISOString(),
});

/** The library as the tidy finds it: the first three pictures have copies (two, one, one), three groups of versions of one picture. */
const withCopies = (data: MockData): MockData => {
  const [a, b, c] = data.images.filter((i) => !i.trashed_at);
  const copies = [a && copyOf(a, 1, "frame_import"), a && copyOf(a, 2, "upload"), b && copyOf(b, 1, "upload"), c && copyOf(c, 1, "frame_import")].filter((i): i is ImageEntry => !!i);
  return { ...data, images: [...data.images, ...copies] };
};

/** Every picture waits for the tidy: the offer above the grid, a check can start. */
export const tidyFresh = (_nowMs: number, base: () => MockData): MockData => {
  const data = withCopies(base());
  return withTidy(data, tidyIdle(live(data)));
};

/** The apply stopped half way: the disk is full, the plan it worked from is still there. */
export const tidyFailed = (nowMs: number, base: () => MockData): MockData => {
  const data = withCopies(base());
  const pending = live(data);
  const stopped: TidyStatus = {
    ...tidyIdle(pending),
    state: "failed",
    phase: "pixels",
    done: 12,
    total: pending,
    error: "disk_full",
    started_at: new Date(nowMs - 600_000).toISOString(),
    plan: tidyPlanOf(data.images, nowMs - 900_000),
  };
  return withTidy(data, stopped);
};

/** Nothing is left to tidy: no notice. */
export const tidyClean = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const finished = new Date(nowMs - 86_400_000).toISOString();
  return withTidy(data, { ...tidyIdle(0), finished_at: finished, result: tidyPlanOf(withCopies(data).images, nowMs).summary });
};

/** A run finished yesterday and left two pictures held by a delivery: the next run is for those. */
export const tidyHeld = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const summary = { ...tidyPlanOf(withCopies(data).images, nowMs).summary, held: 2 };
  return withTidy(data, { ...tidyIdle(2), state: "done", finished_at: new Date(nowMs - 86_400_000).toISOString(), result: summary });
};
