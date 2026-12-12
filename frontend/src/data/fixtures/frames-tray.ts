/**
 * Fixtures of the Rahmen page's library tray (a sparse tray looked lost): one, three and 200 pictures, long titles, and a household with one frame (Enter sends at once).
 * Every name here is invented; the pictures are the default library's generated art.
 */
import type { ImageEntry } from "../../api/contract";
import type { MockData } from "../fixtures";

const DAY = 86_400_000;

/** The library cut to `n` pictures; past its own size it repeats them under new ids, a day older each round. */
const library = (data: MockData, n: number): ImageEntry[] =>
  Array.from({ length: n }, (_, i) => {
    const src = data.images[i % data.images.length]!;
    if (i < data.images.length) return src;
    const round = Math.floor(i / data.images.length);
    const created = new Date(Date.parse(src.created_at) - round * 30 * DAY).toISOString();
    return { ...src, id: `${src.id}-r${round}`, sha256: `${src.sha256}${round}`, title: src.title && `${src.title} ${round + 1}`, created_at: created, origins: [] };
  });

const withImages = (data: MockData, images: ImageEntry[]): MockData => {
  const ids = new Set(images.map((i) => i.id));
  return { ...data, images, albums: data.albums.map((a) => ({ ...a, image_ids: a.image_ids.filter((id) => ids.has(id)) })) };
};

/** One picture in the library. */
export const trayOne = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withImages(data, library(data, 1));
};

/** Three pictures: the tray is short and still a whole panel. */
export const trayThree = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withImages(data, library(data, 3));
};

/** 200 pictures: the tray scrolls inside itself and loads the next page at its end. */
export const trayMany = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withImages(data, library(data, 200));
};

/** Titles far longer than a tile: one line each, cut with an ellipsis. */
export const trayLongTitles = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const long = ["Abendlicht über dem Hafen von Kirkwall nach dem langen Regen", "Großmutters Garten im Spätsommer, kurz vor der Ernte", "Donaudampfschifffahrtsgesellschaftskapitän"];
  return { ...data, images: data.images.map((i, n) => (n < 6 && i.title ? { ...i, title: long[n % long.length]! } : i)) };
};

/** A household with one frame: Enter on a tray picture sends it there at once. */
export const trayOneFrame = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.slice(0, 1);
  const ids = new Set(frames.map((f) => f.info.device_id));
  return { ...data, bootstrap: { ...data.bootstrap, frames, deliveries: data.bootstrap.deliveries.filter((d) => ids.has(d.device_id)) } };
};
