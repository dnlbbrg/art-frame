import { describe, expect, it } from "vitest";
import { buildFixture } from "../src/data/fixtures";

const NOW = Date.UTC(2026, 11, 10, 12);

describe("busyHousehold fixture", () => {
  const data = buildFixture("busyHousehold", NOW);
  const frameIds = new Set(data.bootstrap.frames.map((f) => f.info.device_id));

  it("holds 640 pictures with their own ids and twelve frames with their own ids", () => {
    expect(data.images).toHaveLength(640);
    expect(new Set(data.images.map((i) => i.id)).size).toBe(640);
    expect(frameIds.size).toBe(12);
    expect(data.bootstrap.frames.every((f) => f.status?.device_id === f.info.device_id)).toBe(true);
  });

  it("hangs every frame on a wall once and gives each a sync status and no dangling reference", () => {
    const hung = data.bootstrap.places.flatMap((p) => p.placements.map((x) => x.device_id));
    expect(new Set(hung)).toEqual(frameIds);
    expect(hung).toHaveLength(12);
    expect(new Set(Object.keys(data.bootstrap.frame_sync))).toEqual(frameIds);
    expect(data.bootstrap.rotations.every((r) => r.target_type !== "frame" || frameIds.has(r.target_id))).toBe(true);
  });

  it("keeps the album lists in step with the pictures", () => {
    for (const album of data.albums) expect(album.image_ids).toEqual(data.images.filter((i) => i.albums.includes(album.id)).map((i) => i.id));
  });
});
