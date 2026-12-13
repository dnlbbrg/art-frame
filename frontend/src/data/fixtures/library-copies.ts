/**
 * The library before and after a frame's copies of library pictures merged into their originals (frame_dedupe.py).
 * Before: every picture a frame shows or keeps in its album sits twice in the library, the original and an untitled
 * protected copy. After: the copies lie in the trash, each original carries the frame it is on.
 */
import type { FrameSyncStatus, ImageEntry } from "../../api/contract";
import type { MockData } from "../fixtures";

const DAY = 86_400_000;

/** Library pictures that sit in a frame's album without being on screen: [original id, frame index]. */
const IN_ALBUM: [string, number][] = [
  ["img-0004", 0],
  ["img-0006", 1],
  ["img-0009", 0],
];

interface Pair {
  original: string;
  device: string;
}

/** Every original a frame shows or holds, with that frame. */
function pairs(data: MockData): Pair[] {
  const frames = data.bootstrap.frames;
  const shown = frames.filter((f) => f.current_image_id).map((f) => ({ original: f.current_image_id!, device: f.info.device_id }));
  const held = IN_ALBUM.flatMap(([original, i]) => (frames[i] ? [{ original, device: frames[i].info.device_id }] : []));
  return [...shown, ...held].filter((p) => data.images.some((i) => i.id === p.original));
}

const origin = (p: Pair, n: number, nowMs: number): ImageEntry["origins"][number] => ({
  device_id: p.device,
  album_id: 900 + n,
  object_key: `${p.device}/main/app_${n}.jpg`,
  added_at: new Date(nowMs - (n + 1) * 3_600_000).toISOString(),
  removed_at: null,
});

/** The untitled protected copy the frame import made of an original before the merge. */
function copyOf(data: MockData, p: Pair, n: number, nowMs: number, trashed: boolean): ImageEntry {
  const original = data.images.find((i) => i.id === p.original)!;
  const created = new Date(nowMs - (n + 1) * 3_600_000).toISOString();
  return {
    ...original,
    id: `img-copy-${n + 1}`,
    sha256: `c${n}`.padEnd(64, "0"),
    title: null,
    albums: [],
    source: "frame_import",
    protected: true,
    created_at: created,
    trashed_at: trashed ? new Date(nowMs - DAY).toISOString() : null,
    origins: [origin(p, n, nowMs)],
    credit: null,
  };
}

/** Each frame's sync status counts the pictures only it has (the "Von Rahmen" rows). */
function syncOf(data: MockData, images: ImageEntry[]): Record<string, FrameSyncStatus> {
  const only = (device: string): number => images.filter((i) => !i.trashed_at && i.source === "frame_import" && i.origins.some((o) => o.device_id === device)).length;
  return Object.fromEntries(Object.entries(data.bootstrap.frame_sync).map(([device, s]) => [device, { ...s, imported: only(device) }]));
}

/** Before the merge: the original and the frame's copy side by side; the frames point at their copies. */
export const copiesBefore = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const list = pairs(data);
  const copies = list.map((p, n) => copyOf(data, p, n, nowMs, false));
  const images = [...copies, ...data.images];
  const frames = data.bootstrap.frames.map((f) => {
    const n = list.findIndex((p) => p.device === f.info.device_id && p.original === f.current_image_id);
    return n < 0 ? f : { ...f, current_image_id: copies[n]!.id };
  });
  return { ...data, images, bootstrap: { ...data.bootstrap, frames, frame_sync: syncOf(data, images) } };
};

/** After the merge: one tile per picture, marked with its frame; the copies wait in the trash. */
export const copiesAfter = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const list = pairs(data);
  const copies = list.map((p, n) => copyOf(data, p, n, nowMs, true));
  const originals = data.images.map((image) => {
    const extra = list.flatMap((p, n) => (p.original === image.id ? [origin(p, n, nowMs)] : []));
    return extra.length ? { ...image, origins: [...image.origins, ...extra] } : image;
  });
  const images = [...copies, ...originals];
  return { ...data, images, bootstrap: { ...data.bootstrap, frame_sync: syncOf(data, images) } };
};
