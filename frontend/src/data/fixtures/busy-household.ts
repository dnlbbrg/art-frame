/**
 * A household big enough to feel interaction cost: 640 pictures in the library (the Bild mix of the default fixture, with
 * albums) and twelve frames spread over three walls, one slideshow with a weekday rule. Every name and id here is invented.
 */
import type { FrameEntry, ImageEntry, Place, Rotation } from "../../api/contract";
import type { MockData } from "../fixtures";

const PICTURES = 640;
const FRAMES = 12;
const HOURS_36 = 36 * 3_600_000;
const ALBUMS = ["album-familie", "album-reisen", "album-natur", "album-abstrakt"];
const NAMES = ["Büro links", "Flur", "Sofa", "Bett", "Küche", "Esstisch", "Treppe", "Kinderzimmer", "Gästezimmer", "Werkstatt", "Keller", "Terrasse"];

const frameId = (n: number): string => `AA${String(n).padStart(10, "0")}`;

export const busyHousehold = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const images = Array.from({ length: PICTURES }, (_, i): ImageEntry => {
    const from = data.images[i % data.images.length]!;
    return {
      ...from,
      id: `img-${String(i + 1).padStart(4, "0")}`,
      sha256: i.toString(16).padStart(8, "0").repeat(8),
      title: from.title ? `${from.title} ${i + 1}` : null,
      albums: ALBUMS.filter((_, a) => i % (a + 2) === 0),
      trashed_at: null,
      created_at: new Date(nowMs - (i + 1) * HOURS_36).toISOString(),
    };
  });
  const albums = data.albums.map((album) => {
    const ids = images.filter((im) => im.albums.includes(album.id)).map((im) => im.id);
    return { ...album, cover_image_id: ids[0] ?? null, image_ids: ids };
  });
  const frames: FrameEntry[] = Array.from({ length: FRAMES }, (_, i) => {
    const from = structuredClone(data.bootstrap.frames[i % data.bootstrap.frames.length]!);
    const id = frameId(i + 1);
    from.info.device_id = id;
    from.info.name = NAMES[i]!;
    if (from.status) from.status.device_id = id;
    return from;
  });
  const wall = (n: number, name: string, background: string, from: number): Place => ({
    id: `place-wall-${n}`,
    name,
    background_id: background,
    order: n,
    placements: frames.slice(from, from + 4).map((f, k) => ({ device_id: f.info.device_id, x: 0.1 + k * 0.2, y: 0.28, width: 0.12, rotation: 0 })),
  });
  const places = [wall(0, "Wohnzimmer", "wand-sideboard", 0), wall(1, "Büro", "wand-akustik", 4), wall(2, "Obergeschoss", "wand-dachschraege", 8)];
  const slideshow: Rotation = {
    id: "rot-werktags",
    name: "Werktags",
    target_type: "frame",
    target_id: frameId(1),
    album_id: "album-natur",
    album_ids: ["album-natur"],
    source: "albums",
    mode: "rotate",
    replaces_place: false,
    interval_minutes: 60,
    rules: [
      {
        id: "rule-weekdays",
        repeat: "weekly",
        every: 1,
        weekdays: [0, 1, 2, 3, 4],
        month_day: null,
        month_week: null,
        month_weekday: null,
        start_date: "2026-01-05",
        end_date: null,
        start: "07:00",
        end: "09:00",
        end_day: 0,
        skip: [],
        add: [],
        album_id: "",
      },
    ],
    outside: "hold",
    conditions: [],
    order: "shuffle",
    enabled: true,
  };
  return {
    ...data,
    images,
    albums,
    bootstrap: {
      ...data.bootstrap,
      frames,
      places,
      albums,
      rotations: [slideshow],
      rotation_status: { "rot-werktags": { holds: true, conditions: [] } },
      frame_sync: Object.fromEntries(frames.map((f, i) => [f.info.device_id, data.bootstrap.frame_sync[frameId((i % 4) + 1)]!])),
    },
  };
};
