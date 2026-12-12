/**
 * Pictures for mock mode. In the lab the demo photographs (lab/demo, loaded by the harness)
 * stand in; everywhere else (and in unit tests) deterministic abstract compositions as SVG data URIs,
 * so the shipped bundle carries no photograph.
 */
import type { ImageCredit } from "../api/contract";

// [dark ground, mid ground, sun, sky]. Skies are pale blues, greys and mauves, never cream: a cream
// sky in every placeholder made every screenshot read cream whatever the surround did.
const PALETTES: string[][] = [
  ["#1f3a5f", "#f2c14e", "#f78154", "#cfdbe6"],
  ["#2d4a3e", "#d9b26f", "#a63d2f", "#d5e0dc"],
  ["#2a2a3c", "#d8805f", "#e76f51", "#7a9e9f"],
  ["#4a2c2a", "#e8c07d", "#c4543a", "#e3d3d8"],
  ["#143642", "#ec9f05", "#bf3100", "#c9dde3"],
  ["#233d4d", "#fe7f2d", "#a1c181", "#dfe7ea"],
  ["#3d2645", "#e8a0bf", "#f28f6b", "#7aa5a1"],
  ["#1d3557", "#a8dadc", "#e63946", "#eef3f7"],
  ["#364958", "#c9ada1", "#8fb8a4", "#e2e6ea"],
  ["#5b3a29", "#d4a373", "#6b8f71", "#d9e4e8"],
  ["#1b2a41", "#c6a15b", "#cdd5d1", "#e4e8ee"],
  ["#451a2b", "#f08a5d", "#f9ed69", "#d8dde6"],
];

function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Art {
  /** Small picture (480 px long edge with demo photographs). */
  url: string;
  /** The picture at display size (1200 px long edge with demo photographs, else the same as `url`). */
  full: string;
  /** Average-ish colour for the loading ground. */
  avg: string;
  /** German title of a demo photograph; absent for generated art. */
  title?: string;
}

/** The demo set: where the files are, who they credit and what they show. */
export interface DemoSet {
  base: string;
  credit: ImageCredit;
  pictures: readonly { slug: string; title: string; avg: string; landscape: boolean }[];
}

/**
 * The lab harness loads lab/demo/pictures.json into `__afDemo`. The table lives outside the source on purpose:
 * the shipped bundle must carry no photograph name, path or title. Without it (production, unit tests) art is generated.
 */
export function demoSet(): DemoSet | undefined {
  return (globalThis as { __afDemo?: DemoSet }).__afDemo;
}

/** A demo photograph in the shape of the frame: landscape for a wide box, portrait otherwise. Repeats get a number. */
function demoArt(demo: DemoSet, seed: number, width: number, height: number): Art {
  const pool = demo.pictures.filter((p) => p.landscape === width >= height);
  const picture = pool[seed % pool.length]!;
  const round = Math.floor(seed / pool.length);
  return {
    url: `${demo.base}/${picture.slug}-thumb.webp`,
    full: `${demo.base}/${picture.slug}-full.webp`,
    avg: picture.avg,
    title: round > 0 ? `${picture.title} ${round + 1}` : picture.title,
  };
}

export function makeArt(seed: number, width = 300, height = 400): Art {
  const demo = demoSet();
  if (demo) return demoArt(demo, seed, width, height);
  const r = rng(seed * 7919 + 13);
  const p = PALETTES[seed % PALETTES.length] ?? PALETTES[0]!;
  const [dark, a, b, light] = p as [string, string, string, string];
  const w = width;
  const h = height;
  const horizon = h * (0.45 + r() * 0.2);
  const parts: string[] = [];
  // flat colour only: gradients turned every placeholder peach and translucent layers read as stock vector art
  parts.push(`<rect width="${w}" height="${h}" fill="${light}"/>`);
  const sunX = w * (0.25 + r() * 0.5);
  const sunR = w * (0.1 + r() * 0.12);
  parts.push(`<circle cx="${sunX.toFixed(1)}" cy="${(horizon - sunR * (0.6 + r())).toFixed(1)}" r="${sunR.toFixed(1)}" fill="${b}"/>`);
  const layers = 3 + Math.floor(r() * 2);
  for (let i = 0; i < layers; i++) {
    const baseY = horizon + (i * (h - horizon)) / layers;
    const amp = h * (0.05 + r() * 0.08);
    const k = 1 + Math.floor(r() * 3);
    let d = `M0 ${h} L0 ${baseY.toFixed(1)}`;
    for (let x = 0; x <= w; x += w / 12) {
      const y = baseY - Math.sin((x / w) * Math.PI * k + r() * 2) * amp * (0.4 + r() * 0.6);
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    d += ` L${w} ${h} Z`;
    const fill = i === layers - 1 ? dark : i % 2 ? b : a;
    parts.push(`<path d="${d}" fill="${fill}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice">${parts.join("")}</svg>`;
  const url = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  return { url, full: url, avg: a };
}
