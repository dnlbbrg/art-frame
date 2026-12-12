/**
 * The sideboard wall after two of four frames were switched to 31.5 in: two 13.3 in Gen 2 left of the mirror
 * and two 31.5 in Gen 1 (one landscape over the sideboard's right end, one portrait over the mirror's right
 * edge). The stored scale came from the default slots, and the two large frames grew from their top left
 * corner, so they overlap each other and the mirror. The slat wall and the attic hold the same four frames at
 * the same stored spots, so all three walls show where the free areas put them. Every name and id here is invented.
 */
import type { FrameEntry, Place } from "../../api/contract";
import type { MockData } from "../fixtures";

export const wallscale = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const looks: Record<string, Partial<FrameEntry["info"]>> = {
    AA0000000001: { size_class: "31.5", size_class_set: true, mounting: 270 },
    AA0000000002: { size_class: "31.5", size_class_set: true, mounting: 0 },
    AA0000000003: { size_class: "13.3", size_class_set: true, mounting: 0 },
    AA0000000004: { size_class: "13.3", size_class_set: true, mounting: 0 },
  };
  const frames: FrameEntry[] = data.bootstrap.frames.map((f) => ({ ...f, info: { ...f.info, ...looks[f.info.device_id] } }));
  const place: Place = {
    id: "place-sideboard",
    name: "Wohnzimmer",
    background_id: "wand-sideboard",
    order: 0,
    wall_width_mm: 2800,
    placements: [
      { device_id: "AA0000000003", x: 0.1, y: 0.2, width: 0.0954, rotation: 0 },
      { device_id: "AA0000000004", x: 0.22, y: 0.2, width: 0.0954, rotation: 0 },
      { device_id: "AA0000000002", x: 0.55, y: 0.08, width: 0.2179, rotation: 0 },
      { device_id: "AA0000000001", x: 0.62, y: 0.4, width: 0.325, rotation: 0 },
    ],
  };
  const same = (id: string, name: string, background_id: string, order: number): Place => ({ ...place, id, name, background_id, order, placements: structuredClone(place.placements) });
  const places = [place, same("place-slats", "Esszimmer", "wand-akustik", 1), same("place-attic", "Dachboden", "wand-dachschraege", 2)];
  return { ...data, bootstrap: { ...data.bootstrap, frames, places, rotations: [] } };
};
