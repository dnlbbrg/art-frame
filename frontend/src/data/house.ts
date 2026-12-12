/**
 * The house as the panel shows it: floors, rooms and frames in one order, everywhere.
 *
 * The backend sends floors and areas in Home Assistant's own order and never sorts. This file is the only
 * place that orders frames, so the Rahmen page, the wall tabs, the pickers, the setup step and the frame
 * detail's previous and next cannot disagree.
 */
import type { FrameEntry, Home, HomeArea, HomeFloor, Place } from "../api/contract";

export interface HouseRoom {
  area: HomeArea;
  /** Frames of the room, ordered by rule 3. */
  frames: FrameEntry[];
}

export interface HouseSection {
  /** "floor": a real floor. "nofloor": rooms whose floor is missing or unknown. "noroom": frames without an area. */
  kind: "floor" | "nofloor" | "noroom";
  floor: HomeFloor | null;
  rooms: HouseRoom[];
  /** Only for "noroom": the loose frames. */
  frames: FrameEntry[];
  /** Frames in the section (the floor heading's "2 Rahmen"). */
  count: number;
}

export interface House {
  /** Empty when no frame is in a room: show `flat` without headings. */
  sections: HouseSection[];
  /** Every frame in the one order of rule 3. */
  flat: FrameEntry[];
  /** True when at least one frame is in a room of Home Assistant. */
  hasRooms: boolean;
  /** Floor headings show when a real floor section exists and there are at least two sections. */
  floorHeadings: boolean;
}

export const EMPTY_HOME: Home = { floors: [], areas: [], labels: [] };

const collatorFor = (lang: string): Intl.Collator => new Intl.Collator(lang, { numeric: true, sensitivity: "base" });

export const plainName = (frame: FrameEntry): string => frame.info.name;

const codePointOrder = (a: string, b: string): number => {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = (x[i] as string).codePointAt(0)! - (y[i] as string).codePointAt(0)!;
    if (d) return d;
  }
  return x.length - y.length;
};

/** Rule 3: numeric collation on the name, then code point order, then the device id. Total and stable. */
const framesInOrder = (frames: readonly FrameEntry[], lang: string): FrameEntry[] => {
  const collator = collatorFor(lang);
  return [...frames].sort(
    (a, b) =>
      collator.compare(plainName(a), plainName(b)) ||
      codePointOrder(plainName(a), plainName(b)) ||
      codePointOrder(a.info.device_id, b.info.device_id),
  );
};

/** Rules 1 to 5 of the order: floors in HA order, rooms in HA's global area order, frames by name. */
export function houseOf(frames: readonly FrameEntry[], home: Home, lang: string): House {
  const flat = framesInOrder(frames, lang);
  const areaIds = new Set(home.areas.map((a) => a.area_id));
  const roomOf = (f: FrameEntry): string | null => (f.info.area_id && areaIds.has(f.info.area_id) ? f.info.area_id : null);
  const rooms: HouseRoom[] = home.areas
    .map((area) => ({ area, frames: flat.filter((f) => roomOf(f) === area.area_id) }))
    .filter((r) => r.frames.length > 0);
  if (rooms.length === 0) return { sections: [], flat, hasRooms: false, floorHeadings: false };
  const countOf = (list: HouseRoom[]): number => list.reduce((n, r) => n + r.frames.length, 0);
  const sections: HouseSection[] = [];
  const floorIds = new Set(home.floors.map((f) => f.floor_id));
  for (const floor of home.floors) {
    const own = rooms.filter((r) => r.area.floor_id === floor.floor_id);
    if (own.length) sections.push({ kind: "floor", floor, rooms: own, frames: [], count: countOf(own) });
  }
  const unfloored = rooms.filter((r) => !r.area.floor_id || !floorIds.has(r.area.floor_id));
  if (unfloored.length) sections.push({ kind: "nofloor", floor: null, rooms: unfloored, frames: [], count: countOf(unfloored) });
  const loose = flat.filter((f) => roomOf(f) === null);
  if (loose.length) sections.push({ kind: "noroom", floor: null, rooms: [], frames: loose, count: loose.length });
  const floorHeadings = sections.some((s) => s.kind === "floor") && sections.length >= 2;
  return { sections, flat, hasRooms: true, floorHeadings };
}

const areaName = (home: Home, areaId: string | null | undefined): string | null =>
  (areaId && home.areas.find((a) => a.area_id === areaId)?.name) || null;

const lastFour = (frame: FrameEntry): string => frame.info.device_id.slice(-4);

/**
 * Rule 6: the name to show for a frame. Equal names (under the collator) are told apart: outside a room
 * context ("scope" omitted) by the room, "Links, Büro"; inside a room, or when the room is the same or
 * missing, by the last four characters of the device id, "Links, 0001".
 */
export function frameRef(frame: FrameEntry, frames: readonly FrameEntry[], home: Home, lang: string, scope?: "room"): string {
  const collator = collatorFor(lang);
  const name = plainName(frame);
  const twins = frames.filter((f) => f !== frame && f.info.device_id !== frame.info.device_id && collator.compare(plainName(f), name) === 0);
  if (twins.length === 0) return name;
  const room = areaName(home, frame.info.area_id);
  const sameRoom = twins.some((f) => (f.info.area_id ?? null) === (frame.info.area_id ?? null));
  if (scope === "room" || room === null || sameRoom) return `${name}, ${lastFour(frame)}`;
  return `${name}, ${room}`;
}

/** Rule 7: "Name, Raum" (activity, tooltips, accessible names), or the name alone. */
export function longRef(frame: FrameEntry, home: Home): string {
  const room = areaName(home, frame.info.area_id);
  return room ? `${plainName(frame)}, ${room}` : plainName(frame);
}

export interface AreaChoice {
  /** The floor heading, null for the rooms of no floor (headed only when another group has a floor). */
  floor: HomeFloor | null;
  areas: HomeArea[];
}

/**
 * The rooms a new place can be named after: floors in HA order, rooms in HA's global area order, rooms whose name
 * a place already carries left out (case and surrounding spaces ignored). Empty when HA has no rooms.
 */
export function areaChoices(home: Home, places: readonly Place[]): AreaChoice[] {
  const used = new Set(places.map((p) => p.name.trim().toLocaleLowerCase()));
  const free = home.areas.filter((a) => !used.has(a.name.trim().toLocaleLowerCase()));
  const floorIds = new Set(home.floors.map((f) => f.floor_id));
  const groups: AreaChoice[] = home.floors.map((floor) => ({ floor, areas: free.filter((a) => a.floor_id === floor.floor_id) }));
  groups.push({ floor: null, areas: free.filter((a) => !a.floor_id || !floorIds.has(a.floor_id)) });
  return groups.filter((g) => g.areas.length > 0);
}
