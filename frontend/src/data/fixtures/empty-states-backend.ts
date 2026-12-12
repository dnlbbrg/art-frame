/** A household whose account reports no frame: a rescan finds none either (frames, wall and onboarding states). */
import type { MockData } from "../fixtures";

export const rescanNone = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const { sleep } = data.bootstrap;
  return {
    ...data,
    bootstrap: {
      ...data.bootstrap,
      frames: [],
      rotations: [],
      deliveries: [],
      frame_sync: {},
      ...(sleep && { sleep: { ...sleep, frames: [] } }),
    },
  };
};
