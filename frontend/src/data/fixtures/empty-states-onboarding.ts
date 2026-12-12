/** First run states without a wall and without an album (onboarding wall and schedule steps). */
import type { MockData } from "../fixtures";

/** Frames and pictures, but no wall yet: the wall step of the first run shows its empty state. */
export const obNoWalls = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, places: [], rotations: [] } };
};

/** Pictures in the library, but no album and no schedule: the schedule step offers the album of all of them. */
export const obNoAlbums = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return {
    ...data,
    albums: [],
    images: data.images.map((image) => ({ ...image, albums: [] })),
    bootstrap: { ...data.bootstrap, albums: [], rotations: [] },
  };
};
