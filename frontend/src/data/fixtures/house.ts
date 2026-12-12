/**
 * The house around the frames (bootstrap `home`, `info.name_source`, `area_id`, `label_ids`): the three situations of
 * a house. Every name here is invented. `housetidy` has floors and rooms, `housenone` is today's dev Home
 * Assistant (no areas at all), `housemixed` has a room without a floor, a frame without a room and equal names.
 */
import type { FrameEntry, Home } from "../../api/contract";
import type { MockData } from "../fixtures";

type Assignment = { name: string; source: "ha" | "panel" | "device"; area: string | null; labels?: string[] };

function withHouse(data: MockData, home: Home, assignments: Assignment[]): MockData {
  const frames: FrameEntry[] = data.bootstrap.frames.map((entry, i) => {
    const a = assignments[i];
    if (!a) return entry;
    return { ...entry, info: { ...entry.info, name: a.name, name_source: a.source, area_id: a.area, label_ids: a.labels ?? [] } };
  });
  return { ...data, bootstrap: { ...data.bootstrap, frames, home } };
}

/** Two floors in Home Assistant's order (upper first, as HA stores it), three rooms with frames, one label. */
export const housetidy = (_nowMs: number, base: () => MockData): MockData =>
  withHouse(
    base(),
    {
      floors: [
        { floor_id: "obergeschoss", name: "Obergeschoss", icon: "mdi:home-floor-1", level: 1 },
        { floor_id: "erdgeschoss", name: "Erdgeschoss", icon: "mdi:home-floor-0", level: 0 },
      ],
      areas: [
        { area_id: "wohnzimmer", name: "Wohnzimmer", icon: "mdi:sofa", picture: null, floor_id: "erdgeschoss" },
        { area_id: "schlafzimmer", name: "Schlafzimmer", icon: "mdi:bed", picture: null, floor_id: "obergeschoss" },
        { area_id: "arbeitszimmer", name: "Arbeitszimmer", icon: "mdi:desk", picture: null, floor_id: "obergeschoss" },
        { area_id: "keller", name: "Keller", icon: null, picture: null, floor_id: null },
      ],
      labels: [{ label_id: "familie", name: "Familie", icon: "mdi:account-group" }],
    },
    [
      { name: "Sofa", source: "ha", area: "wohnzimmer", labels: ["familie"] },
      { name: "Bett", source: "ha", area: "schlafzimmer", labels: ["familie"] },
      { name: "Schreibtisch", source: "ha", area: "arbeitszimmer" },
      { name: "Regal", source: "ha", area: "wohnzimmer" },
    ],
  );

/** No areas, no floors, no assignments: the flat list and the admin's one quiet note. */
export const housenone = (_nowMs: number, base: () => MockData): MockData =>
  withHouse(base(), { floors: [], areas: [], labels: [] }, [
    { name: "Frame 9B", source: "device", area: null },
    { name: "Frame 51", source: "device", area: null },
    { name: "Frame 7C", source: "device", area: null },
    { name: "Frame 20", source: "device", area: null },
  ]);

/** A room without a floor, a frame in no room, a legacy panel name and two frames called "Links". */
export const housemixed = (_nowMs: number, base: () => MockData): MockData =>
  withHouse(
    base(),
    {
      floors: [{ floor_id: "erdgeschoss", name: "Erdgeschoss", icon: "mdi:home-floor-0", level: 0 }],
      areas: [
        { area_id: "kueche", name: "Küche", icon: "mdi:silverware-fork-knife", picture: null, floor_id: "erdgeschoss" },
        { area_id: "gaestezimmer", name: "Gästezimmer", icon: "mdi:bed-double", picture: null, floor_id: null },
        { area_id: "flur", name: "Flur", icon: "mdi:door", picture: null, floor_id: "gelöscht" },
      ],
      labels: [],
    },
    [
      { name: "Links", source: "ha", area: "kueche" },
      { name: "Links", source: "panel", area: "gaestezimmer" },
      { name: "Gang", source: "device", area: null },
      { name: "Mitte", source: "ha", area: "flur" },
    ],
  );
