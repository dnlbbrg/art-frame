/**
 * The wall with its labels and rooms: two floors, a living room with two walls
 * (so the second tab row shows), a bedroom, one frame sending, one waiting, one offline and one whose last delivery
 * failed. Every name here is invented.
 */
import type { DeliveryEntry, FrameEntry, Place } from "../../api/contract";
import type { MockData } from "../fixtures";

const at = (nowMs: number, ageSeconds: number): string => new Date(nowMs - ageSeconds * 1000).toISOString();

export const wallfeatures = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const assignments = [
    { name: "Sofa", area: "wohnzimmer", online: true },
    { name: "Büro Fenster", area: "wohnzimmer", online: true },
    { name: "Bett", area: "schlafzimmer", online: false },
    { name: "Kommode", area: "schlafzimmer", online: true },
  ];
  const frames: FrameEntry[] = data.bootstrap.frames.map((entry, i) => {
    const a = assignments[i];
    if (!a) return entry;
    return {
      ...entry,
      info: { ...entry.info, name: a.name, name_source: "ha", area_id: a.area, label_ids: [] },
      status: entry.status && { ...entry.status, online: a.online },
    };
  });
  const [one, two, three, four] = frames.map((f) => f.info.device_id) as [string, string, string, string];
  const places: Place[] = [
    {
      id: "place-sofawand",
      name: "Sofawand",
      background_id: "wand-sideboard",
      order: 0,
      placements: [
        { device_id: one, x: 0.12, y: 0.25, width: 0.12, rotation: 0 },
        { device_id: two, x: 0.74, y: 0.25, width: 0.12, rotation: 0 },
      ],
    },
    { id: "place-fenster", name: "Fensterwand", background_id: "wand-akustik", order: 1, placements: [{ device_id: two, x: 0.4, y: 0.3, width: 0.11, rotation: 0 }] },
    {
      id: "place-schlaf",
      name: "Schlafzimmerwand",
      background_id: "wand-dachschraege",
      order: 2,
      placements: [
        { device_id: three, x: 0.28, y: 0.245, width: 0.12, rotation: 0 },
        { device_id: four, x: 0.43, y: 0.245, width: 0.12, rotation: 0 },
      ],
    },
  ];
  const template = data.bootstrap.deliveries[0] as DeliveryEntry;
  const job = (n: number, device_id: string, phase: DeliveryEntry["phase"], age: number): DeliveryEntry => ({
    ...template,
    id: `dlv-wf-${n}`,
    device_id,
    phase,
    created_at: at(nowMs, age),
    updated_at: at(nowMs, Math.max(0, age - 12)),
    error: phase === "failed" ? "Das Bild ist größer als erlaubt" : null,
  });
  return {
    ...data,
    bootstrap: {
      ...data.bootstrap,
      frames,
      places,
      deliveries: [job(1, one, "uploading", 6), job(2, two, "queued", 3), job(3, four, "failed", 300)],
      home: {
        floors: [
          { floor_id: "obergeschoss", name: "Obergeschoss", icon: "mdi:home-floor-1", level: 1 },
          { floor_id: "erdgeschoss", name: "Erdgeschoss", icon: "mdi:home-floor-0", level: 0 },
        ],
        areas: [
          { area_id: "wohnzimmer", name: "Wohnzimmer", icon: "mdi:sofa", picture: null, floor_id: "erdgeschoss" },
          { area_id: "schlafzimmer", name: "Schlafzimmer", icon: "mdi:bed", picture: null, floor_id: "obergeschoss" },
        ],
        labels: [],
      },
    },
  };
};
