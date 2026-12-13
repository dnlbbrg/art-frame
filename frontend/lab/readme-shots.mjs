#!/usr/bin/env node
/**
 * Writes the README screenshots to docs/images/ from the lab build (mock transport, demo pictures only).
 *
 *   npm run build:lab && node lab/readme-shots.mjs [--port 5391] [--out <dir>]
 *
 * English interface, 1440 px wide, light theme, plus one dark shot. The frame names and the pictures
 * come from the lab fixture and frontend/lab/demo; nothing here talks to a real Home Assistant.
 */
import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] ?? "1"]] : acc), []));
const port = Number(args.port ?? 5391);
const out = resolve(args.out ?? join(here, "../../docs/images"));
const WIDTH = 1440;
const HEIGHT = 900;

/**
 * A calm house for the pictures: no running, stuck or failed job and no paused or temporary notice, every frame online with a healthy battery.
 * It clears them in the store after the fixture loaded, so the fixtures stay untouched.
 * Shots: wall (real size, four frames), frames, a frame in detail, the "Shows" editor, library, studio, schedules.
 */
const calm = async (page) => {
  await page.evaluate(() => {
    const store = document.querySelector("artframe-studio-panel").store;
    const frames = store.state.frames.map((f) => ({
      ...f,
      temporary: null,
      schedule_paused: null,
      status: f.status && { ...f.status, online: true, battery: Math.max(f.status.battery ?? 0, 60), observed_at: new Date().toISOString() },
    }));
    store.set({ deliveries: [], frames });
  });
  await page.waitForTimeout(600);
};

/**
 * The library as it behaves now: one tile per picture. The mock repeats the 20 demo photographs with a number
 * ("Geranien vor dem Restaurant 2"), so repeats are dropped, and one original gets the quiet "on <frame>" mark.
 */
const oneEntryPerPicture = async (page) => {
  await page.evaluate(() => {
    const store = document.querySelector("artframe-studio-panel").store;
    const sofa = store.state.frames.find((f) => f.info.name === "Sofa")?.info.device_id;
    const keep = new Set();
    const libraries = Object.fromEntries(
      Object.entries(store.state.libraries).map(([key, cache]) => {
        const seen = new Set();
        const images = cache.images
          .filter((i) => !/ \d+$/.test(i.title ?? "") && !seen.has(i.thumb_url) && seen.add(i.thumb_url))
          .map((i) => (i.title === "Hof auf Ameland" && sofa ? { ...i, origins: [{ device_id: sofa, album_id: 1, object_key: "demo", added_at: i.created_at, removed_at: null }] } : i));
        images.forEach((i) => keep.add(i.id));
        return [key, { ...cache, images, total: images.length }];
      }),
    );
    // album and source counts follow the pictures that are left
    const albums = store.state.albums.map((a) => ({ ...a, image_ids: a.image_ids.filter((id) => keep.has(id)) }));
    const frameSync = Object.fromEntries(Object.entries(store.state.frameSync).map(([id, st]) => [id, { ...st, imported: 0 }]));
    const own = libraries["all|||"]?.images ?? [];
    for (const i of own.filter((x) => x.source === "frame_import")) for (const o of i.origins ?? []) if (frameSync[o.device_id]) frameSync[o.device_id].imported += 1;
    for (const [key, cache] of Object.entries(libraries)) {
      if (!key.startsWith("imports")) continue;
      const images = cache.images.filter((i) => i.source === "frame_import");
      libraries[key] = { ...cache, images, total: images.length };
    }
    store.set({ libraries, albums, frameSync });
  });
  await page.waitForTimeout(600);
};

/** Shots: file name, fixture, route, theme and the wait before the picture. Every shot runs `calm` first. */
const SHOTS = [
  { file: "wall.png", fixture: "wallscale", route: "wall", prepare: oneEntryPerPicture },
  { file: "wall-dark.png", fixture: "wallscale", route: "wall", dark: true, prepare: oneEntryPerPicture },
  { file: "frames.png", fixture: "wallscale", route: "frames", prepare: oneEntryPerPicture },
  { file: "frame-detail.png", fixture: "sourceOwnAlbums", route: "frames/AA0000000003", height: 1180 },
  { file: "frame-shows.png", fixture: "sourceOwnAlbums", route: "frames/AA0000000003?shows=edit", wait: 2000, prepare: oneEntryPerPicture },
  { file: "library.png", fixture: "default", route: "library", prepare: oneEntryPerPicture },
  { file: "image-studio.png", fixture: "default", route: "library/image/img-0001/studio", wait: 2500 },
  { file: "slideshows.png", fixture: "sleepnacht", route: "schedules" },
];

if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch({ headless: true });
  for (const shot of SHOTS) {
    const context = await browser.newContext({
      viewport: { width: WIDTH, height: shot.height ?? HEIGHT },
      deviceScaleFactor: 1,
      colorScheme: shot.dark ? "dark" : "light",
      reducedMotion: "reduce",
      locale: "en-GB",
    });
    try {
      // the editor formats numbers by the document language: English shots need "0.0°", not "0,0°"
      await context.addInitScript(() => document.addEventListener("readystatechange", () => document.documentElement.setAttribute("lang", "en")));
      const page = await context.newPage();
      await page.goto(stateUrl(port, { fixture: shot.fixture, route: shot.route, dark: !!shot.dark, lang: "en" }), { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(shot.wait ?? 1500);
      await calm(page);
      await shot.prepare?.(page);
      // no focus ring or marker left from loading
      await page.evaluate(() => {
        let el = document.activeElement;
        while (el) {
          el.blur?.();
          el = el.shadowRoot?.activeElement;
        }
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: join(out, shot.file) });
      console.log(`wrote ${shot.file}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
