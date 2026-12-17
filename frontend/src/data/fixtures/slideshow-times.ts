/**
 * Slideshows that run on repeating times and conditions. Every name is invented, the dates are relative to "now" so the fixture
 * stays current at any date. `slideshowTimes`: the default fixture plus a children's room slideshow every second weekend and every
 * Wednesday afternoon, a guest room one with a condition whose entity is gone, a hallway one on weekday mornings while its light is on, a
 * holiday one that is over, and the nobody-home setting with twelve skipped changes on the first frame.
 */
import type { Album, Rotation, RotationStatus, TimeRule } from "../../api/contract";
import type { MockData } from "../fixtures";
import { dayOf, isoOf, weekdayOf } from "../mock-rules";
import { haToday } from "../store-rules";

const rule = (id: string, over: Partial<TimeRule>): TimeRule => ({
  id,
  repeat: "weekly",
  every: 1,
  weekdays: [],
  month_day: null,
  month_week: null,
  month_weekday: null,
  start_date: "2026-01-05",
  end_date: null,
  start: "00:00",
  end: "00:00",
  end_day: 0,
  skip: [],
  add: [],
  album_id: "",
  ...over,
});

const slideshow = (id: string, over: Partial<Rotation>): Rotation => ({
  id,
  target_type: "frame",
  target_id: "AA0000000001",
  album_id: "album-natur",
  album_ids: ["album-natur"],
  source: "albums",
  mode: "rotate",
  replaces_place: false,
  interval_minutes: 60,
  rules: [],
  outside: "hold",
  conditions: [],
  order: "shuffle",
  enabled: true,
  ...over,
});

export const slideshowTimes = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const today = dayOf(haToday(undefined, nowMs));
  const six = data.images.slice(0, 6).map((i) => i.id);
  const album = (id: string, name: string, ids: string[]): Album => ({ id, name, cover_image_id: ids[0] ?? null, image_ids: ids, created_at: new Date(nowMs - 20 * 86_400_000).toISOString() });
  const albums = [...data.albums, album("album-kinderzimmer", "Kinderzimmer", six), album("album-kim", "Kim", [])];
  const images = data.images.map((i) => (six.includes(i.id) ? { ...i, albums: [...i.albums, "album-kinderzimmer"] } : i));
  const rotations: Rotation[] = [
    ...data.bootstrap.rotations,
    slideshow("rot-kinderzimmer", {
      name: "Kinderzimmer",
      album_id: "album-kinderzimmer",
      album_ids: ["album-kinderzimmer"],
      rules: [
        // every second Friday to Sunday, counted from a Friday in the past so the next one starts in three days
        rule("kim", { every: 2, weekdays: [weekdayOf(today + 3)], start_date: isoOf(today - 39), start: "16:00", end: "18:00", end_day: 2 }),
        rule("wed", { weekdays: [weekdayOf(today)], start_date: isoOf(today - 56), start: "14:00", end: "18:00" }),
      ],
    }),
    slideshow("rot-gaestezimmer", {
      name: "Gästezimmer",
      target_id: "AA0000000002",
      conditions: [{ kind: "entity", entity_id: "input_boolean.alt", persons: [], state: "on" }],
    }),
    slideshow("rot-flur", {
      name: "Flur",
      target_type: "place",
      target_id: "place-kueche",
      rules: [rule("am", { weekdays: [0, 1, 2, 3, 4], start_date: isoOf(today - 60), start: "07:00", end: "09:00" })],
      conditions: [{ kind: "entity", entity_id: "light.flur", persons: [], state: "on" }],
    }),
    slideshow("rot-sommer", {
      name: "Sommer",
      target_id: "AA0000000003",
      rules: [rule("summer", { repeat: "daily", start_date: isoOf(today - 40), end_date: isoOf(today - 27), end_day: 1 })],
    }),
  ];
  const status: Record<string, RotationStatus> = {
    "rot-kinderzimmer": { holds: true, conditions: [] },
    "rot-gaestezimmer": { holds: false, conditions: [{ index: 0, holds: false, broken: true, detail: null }] },
    "rot-flur": { holds: true, conditions: [{ index: 0, holds: true, broken: false, detail: null }] },
    "rot-sommer": { holds: true, conditions: [] },
  };
  const sleep = data.bootstrap.sleep ?? { plans: [], holds: [], frames: [] };
  return {
    ...data,
    albums,
    images,
    bootstrap: {
      ...data.bootstrap,
      albums,
      rotations,
      rotation_status: status,
      sleep: { ...sleep, nobody_home: { device_ids: [], persons: [], away: false, away_since: null, skipped_30d: { AA0000000001: 12 } } },
    },
  };
};
