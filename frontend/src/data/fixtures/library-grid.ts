/**
 * Library grid fixtures: the default library with true aspect ratios, so the justified rows
 * show portrait, landscape, square, panorama and strip pictures side by side. Each picture keeps its id, title
 * and albums; only its size and thumbnail change.
 */
import type { ImageEntry } from "../../api/contract";
import { makeArt } from "../art";
import type { MockData } from "../fixtures";

/** Thumbnail edge on its long side; the art is drawn at the picture's own ratio. */
const LONG = 400;

const resized = (image: ImageEntry, index: number, ratio: number): ImageEntry => {
  const w = ratio >= 1 ? LONG : Math.round(LONG * ratio);
  const h = ratio >= 1 ? Math.round(LONG / ratio) : LONG;
  const art = makeArt(index, w, h);
  return { ...image, width: Math.round(ratio * 3000), height: 3000, thumb_url: art.url, image_url: art.full, avg_color: art.avg };
};

const withRatios = (data: MockData, ratios: readonly number[]): MockData => ({
  ...data,
  images: data.images.map((image, i) => resized(image, i, ratios[i % ratios.length]!)),
});

/** Portrait, landscape, square, a 2.4 : 1 panorama and a 1 : 2 strip in one library. */
const MIXED = [0.75, 1.5, 0.75, 1, 2.4, 0.667, 1.333, 0.75, 0.75, 1.78, 0.5, 1.5, 0.8, 1, 3, 0.75, 1.5, 0.75, 1.2, 0.75];
/** Landscape pictures only (4 : 3, 3 : 2, 16 : 9). */
const LANDSCAPE = [1.333, 1.5, 1.78, 1.333, 1.5];
/** Panoramas among portrait pictures, for the phone's own-row rule. */
const PANORAMA = [0.75, 0.75, 2.4, 0.75, 0.75, 0.75, 3, 0.75, 0.75, 2.2];

export const libMixed = (_nowMs: number, base: () => MockData): MockData => withRatios(base(), MIXED);
export const libLandscape = (_nowMs: number, base: () => MockData): MockData => withRatios(base(), LANDSCAPE);
export const libPano = (_nowMs: number, base: () => MockData): MockData => withRatios(base(), PANORAMA);
