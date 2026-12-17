/**
 * Coverage states "frames": every pair of generation, size, frame colour and mounting on twelve frames (all-pairs over the
 * 2 x 3 x 2 x 4 = 48 physical combinations), spread over two floors and three rooms. Every name is invented.
 * `framescoverage` is the admin's house, `framescoveragenonadmin` the same house for a non-admin, `framescoveragestates` four frames
 * in the edge states of the list: offline, low battery, a Gen 1 that may lag, an unknown model.
 */
import type { FrameColor, FrameEntry, Home, SizeClass } from "../../api/contract";
import type { MockData } from "../fixtures";

const SIZES: Record<1 | 2, SizeClass[]> = { 1: ["7.3", "13.3", "31.5"], 2: ["7.1", "13.3", "31.5"] };
const FACTORY: Record<1 | 2, FrameColor> = { 1: "black", 2: "walnut" };
type Mounting = 0 | 90 | 180 | 270;

/** One row per frame: generation, size index (small, middle, large), factory colour or `other`, mounting. */
export type CoverageCombo = { gen: 1 | 2; size: 0 | 1 | 2; other: boolean; mounting: Mounting };

/**
 * The twelve rows: size x mounting is complete (3 x 4), generation and colour are laid over it so that every pair of
 * the four factors appears at least once (test/frames-coverage-fixture.test.ts proves it).
 */
export const COVERAGE_COMBOS: CoverageCombo[] = [
  { gen: 1, size: 0, other: false, mounting: 0 },
  { gen: 2, size: 1, other: false, mounting: 0 },
  { gen: 1, size: 2, other: true, mounting: 0 },
  { gen: 2, size: 0, other: true, mounting: 90 },
  { gen: 1, size: 1, other: true, mounting: 90 },
  { gen: 2, size: 2, other: false, mounting: 90 },
  { gen: 2, size: 0, other: false, mounting: 180 },
  { gen: 1, size: 1, other: false, mounting: 180 },
  { gen: 2, size: 2, other: true, mounting: 180 },
  { gen: 1, size: 0, other: true, mounting: 270 },
  { gen: 2, size: 1, other: true, mounting: 270 },
  { gen: 1, size: 2, other: false, mounting: 270 },
];

const NAMES = ["Erker", "Kamin", "Galerie", "Nische", "Leseecke", "Fensterbank", "Konsole", "Treppe", "Pfeiler", "Sekretär", "Bogen", "Atelier"];

const HOME: Home = {
  floors: [
    { floor_id: "oben", name: "Obergeschoss", icon: "mdi:home-floor-1", level: 1 },
    { floor_id: "unten", name: "Erdgeschoss", icon: "mdi:home-floor-0", level: 0 },
  ],
  areas: [
    { area_id: "salon", name: "Salon", icon: "mdi:sofa", picture: null, floor_id: "unten" },
    { area_id: "bibliothek", name: "Bibliothek", icon: "mdi:bookshelf", picture: null, floor_id: "unten" },
    { area_id: "studio", name: "Studio", icon: "mdi:palette", picture: null, floor_id: "oben" },
  ],
  labels: [],
};
const ROOMS = ["salon", "salon", "bibliothek", "bibliothek", "studio", "studio", "salon", "bibliothek", "studio", "salon", "bibliothek", "studio"];

/** A frame of the combination, cloned from a default frame of the same generation (its capabilities and picture). */
function comboFrame(template: FrameEntry, c: CoverageCombo, i: number): FrameEntry {
  const id = `QA${String(i + 1).padStart(10, "0")}`;
  const size = SIZES[c.gen][c.size] as SizeClass;
  return {
    ...template,
    info: {
      ...template.info,
      device_id: id,
      name: NAMES[i] ?? id,
      name_source: "ha",
      area_id: ROOMS[i] ?? null,
      label_ids: [],
      generation: c.gen,
      model: c.gen === 1 ? "AI Art Frame" : "AI Art Frame 2",
      mounting: c.mounting,
      orientation: c.mounting % 180 === 0 ? "portrait" : "landscape",
      size_class: size,
      size_class_set: true,
      frame_color: c.other ? "other" : FACTORY[c.gen],
      frame_color_set: true,
    },
    status: template.status ? { ...template.status, device_id: id, online: true, battery: 40 + i * 5 } : null,
    temporary: null,
    schedule_paused: null,
    next_change: null,
    reported_may_lag: c.gen === 1,
  };
}

function coverageHouse(base: () => MockData): MockData {
  const data = base();
  const [gen1, , gen2] = data.bootstrap.frames;
  if (!gen1 || !gen2) throw new Error("framescoverage needs the default frames");
  const frames = COVERAGE_COMBOS.map((c, i) => comboFrame(c.gen === 1 ? gen1 : gen2, c, i));
  return { ...data, bootstrap: { ...data.bootstrap, frames, home: HOME, deliveries: [] } };
}

export const framescoverage = (_nowMs: number, base: () => MockData): MockData => coverageHouse(base);

export const framescoveragenonadmin = (_nowMs: number, base: () => MockData): MockData => {
  const data = coverageHouse(base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

/** Offline, low battery (5 %), a Gen 1 that may lag and an unknown model, in one room each, no schedule. */
export const framescoveragestates = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f, i): FrameEntry => {
    const info = { ...f.info, area_id: ["salon", "bibliothek", "studio", "salon"][i] ?? null, name_source: "ha" as const, label_ids: [] };
    const status = f.status ? { ...f.status } : null;
    if (i === 0 && status) status.online = false;
    if (i === 1 && status) status.battery = 5;
    if (i === 3) {
      info.generation = null;
      info.model = "Unbekanntes Modell";
    }
    return { ...f, info, status, next_change: null, temporary: null, schedule_paused: null, reported_may_lag: i === 2 ? true : f.reported_may_lag };
  });
  return { ...data, bootstrap: { ...data.bootstrap, frames, home: HOME, deliveries: [] } };
};
