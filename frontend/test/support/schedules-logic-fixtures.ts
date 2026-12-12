import type { Rotation } from "../../src/api/contract";

export const rot = (patch: Partial<Rotation> = {}): Rotation => ({
  id: "r1",
  target_type: "frame",
  target_id: "F1",
  album_id: "a1",
  album_ids: ["a1"],
  source: "albums",
  mode: "rotate",
  replaces_place: false,
  interval_minutes: 120,
  windows: [],
  order: "shuffle",
  quiet_hours: null,
  enabled: true,
  ...patch,
});

// 2026-12-10 is a Thursday (weekday 3).
export const at = (h: number, m = 0, day = 10): Date => new Date(2026, 11, day, h, m);
