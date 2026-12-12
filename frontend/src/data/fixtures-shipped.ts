/** The four shipped wall backgrounds of the mock data, split from fixtures.ts. */
import type { BackgroundEntry } from "../api/contract";

const STATIC_PREFIX = "/artframe_studio_static";

export const SHIPPED: BackgroundEntry[] = [
  {
    id: "wand-sideboard",
    name: { de: "Sideboard mit Spiegel", en: "Sideboard with mirror" },
    shipped: true,
    url: `${STATIC_PREFIX}/backgrounds/wand-sideboard.jpg`,
    width_mm: 4100,
    free_areas: [
      { x: 0.045, y: 0.015, w: 0.32, h: 0.52 },
      { x: 0.045, y: 0.015, w: 0.22, h: 0.675 },
      { x: 0.657, y: 0.015, w: 0.213, h: 0.675 },
      { x: 0.395, y: 0.555, w: 0.475, h: 0.135 },
    ],
    default_slots: [
      { x: 0.08, y: 0.03, width: 0.08 },
      { x: 0.72, y: 0.03, width: 0.08 },
      { x: 0.08, y: 0.275, width: 0.08 },
      { x: 0.72, y: 0.275, width: 0.08 },
      { x: 0.08, y: 0.52, width: 0.08 },
      { x: 0.72, y: 0.52, width: 0.08 },
    ],
  },
  {
    id: "wand-akustik",
    name: { de: "Akustikwand", en: "Slat wall" },
    shipped: true,
    url: `${STATIC_PREFIX}/backgrounds/wand-akustik.jpg`,
    width_mm: 4400,
    free_areas: [
      { x: 0.15, y: 0.03, w: 0.1, h: 0.57 },
      { x: 0.15, y: 0.27, w: 0.15, h: 0.33 },
      { x: 0.405, y: 0.03, w: 0.1, h: 0.66 },
      { x: 0.745, y: 0.03, w: 0.1, h: 0.66 },
      { x: 0.15, y: 0.445, w: 0.695, h: 0.155 },
      { x: 0.27, y: 0.445, w: 0.575, h: 0.245 },
    ],
    default_slots: [
      { x: 0.15, y: 0.33, width: 0.08 },
      { x: 0.43, y: 0.33, width: 0.08 },
      { x: 0.735, y: 0.45, width: 0.07 },
      { x: 0.34, y: 0.575, width: 0.07 },
      { x: 0.64, y: 0.575, width: 0.07 },
      { x: 0.15, y: 0.02, width: 0.08 },
    ],
  },
  {
    id: "wand-regal",
    name: { de: "Esszimmer", en: "Dining room" },
    shipped: true,
    url: `${STATIC_PREFIX}/backgrounds/wand-regal.jpg`,
    width_mm: 2000,
    free_areas: [
      { x: 0.015, y: 0.015, w: 0.18, h: 0.97 },
      { x: 0.625, y: 0.015, w: 0.36, h: 0.465 },
      { x: 0.715, y: 0.015, w: 0.27, h: 0.97 },
    ],
    default_slots: [
      { x: 0.05, y: 0.03, width: 0.105 },
      { x: 0.8, y: 0.03, width: 0.105 },
      { x: 0.05, y: 0.345, width: 0.105 },
      { x: 0.8, y: 0.345, width: 0.105 },
      { x: 0.05, y: 0.66, width: 0.105 },
      { x: 0.8, y: 0.66, width: 0.105 },
    ],
  },
  {
    id: "wand-dachschraege",
    name: { de: "Dachschräge", en: "Attic wall" },
    shipped: true,
    url: `${STATIC_PREFIX}/backgrounds/wand-dachschraege.jpg`,
    width_mm: 4000,
    free_areas: [
      { x: 0.22, y: 0.015, w: 0.11, h: 0.455 },
      { x: 0.22, y: 0.08, w: 0.18, h: 0.39 },
      { x: 0.22, y: 0.13, w: 0.23, h: 0.34 },
      { x: 0.22, y: 0.18, w: 0.285, h: 0.29 },
      { x: 0.22, y: 0.225, w: 0.33, h: 0.245 },
      { x: 0.22, y: 0.27, w: 0.38, h: 0.2 },
      { x: 0.22, y: 0.32, w: 0.43, h: 0.15 },
      { x: 0.22, y: 0.37, w: 0.48, h: 0.1 },
      { x: 0.425, y: 0.53, w: 0.38, h: 0.185 },
      { x: 0.905, y: 0.5, w: 0.08, h: 0.4 },
    ],
    default_slots: [
      { x: 0.42, y: 0.17, width: 0.08 },
      { x: 0.6, y: 0.3, width: 0.08 },
      { x: 0.225, y: 0.015, width: 0.08 },
      { x: 0.225, y: 0.325, width: 0.08 },
      { x: 0.44, y: 0.555, width: 0.08 },
      { x: 0.64, y: 0.555, width: 0.08 },
    ],
  },
];
