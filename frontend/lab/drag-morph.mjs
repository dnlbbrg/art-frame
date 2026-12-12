#!/usr/bin/env node
/**
 * Drag lab (the shared drag engine, af-drag-ghost): drives real pointer drags in Chromium on the mock panel and
 * captures every phase of a picture's way: the press, the ghost grown at the cursor, the ghost morphed over a
 * target, the landing (drop in, seat ring) as a PNG series, the landed state and a cancelled flight back. Places:
 * the wall tray onto a frame, the house tray onto a frame, a library selection onto an album; a finger's long
 * press on the wall at tablet width; the phone wall (390): a finger holds a picture in the picker sheet, the
 * sheet steps aside and the picture drops into a frame on the wall, and a second one is released off every frame.
 *
 * Every shot logs the ghost's distance from the pointer, measured at the point of the picture that was pressed
 * (the grab point); measure.json fails a shot over MAX_PX. Near a frame the ghost sits in the frame's picture
 * area instead: then the pointer must be within REACH of the ghost and the ghost inside the frame's slot.
 *
 *   LAB_BUILD=1 npx vite build --outDir <scratch>/bundle && LAB_BUNDLE=<scratch>/bundle node lab/drag-morph.mjs --port 5341 --out <dir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";
import { DEEP, glide, log, MAX_PX, series, SETTLE, shot } from "./drag-shared.mjs";
import { stateUrl } from "./state-url.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const PORT = Number(args.port ?? 5341);
const OUT = resolve(args.out ?? ".lab-out/drag-morph");

async function open(browser, { width, height, dark, route, touch = false, reduced = false }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: touch,
    isMobile: touch && width < 600,
    colorScheme: dark ? "dark" : "light",
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const page = await context.newPage();
  await page.addInitScript(DEEP);
  await page.goto(stateUrl(PORT, { fixture: "default", route, dark }));
  await page.waitForFunction(() => !!document.querySelector("artframe-studio-panel")?.shadowRoot, null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  return { context, page };
}

/** A mouse drag from `tile` to `target`, every phase shot into `dir`. */
async function mouseDrag(page, dir, { tile, target, air, prefix = "" }) {
  const press = { x: tile.left + tile.width / 2, y: tile.top + tile.height * 0.3 };
  const grab = { u: (press.x - tile.left) / tile.width, v: (press.y - tile.top) / tile.height };
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await shot(page, dir, `${prefix}01-press`, null, null);
  const lift = { x: press.x, y: press.y - 14 };
  await page.mouse.move(lift.x, lift.y);
  await page.waitForTimeout(40);
  await shot(page, dir, `${prefix}02-lift-start`, lift, grab, false);
  await glide(page, lift, air);
  await page.waitForTimeout(SETTLE);
  await shot(page, dir, `${prefix}03-enlarged-at-cursor`, air, grab);
  // the glide into the frame's picture area, as painted frames
  await series(page, dir, `${prefix}04a-into-target-series`, () => glide(page, air, target), 420);
  await shot(page, dir, `${prefix}04-over-target-morphed`, target, grab);
  await series(page, dir, `${prefix}05-drop-series`, () => page.mouse.up());
  await shot(page, dir, `${prefix}06-landed`, null, null);
  return grab;
}

/** A drag lifted from `tile` and cancelled with Escape mid-air: the flight back. */
async function cancelDrag(page, dir, { tile, air, prefix = "" }) {
  const press = { x: tile.left + tile.width / 2, y: tile.top + tile.height * 0.5 };
  const grab = { u: 0.5, v: 0.5 };
  await page.mouse.move(press.x, press.y);
  await page.mouse.down();
  await glide(page, press, { x: press.x, y: press.y - 20 }, 3);
  await glide(page, { x: press.x, y: press.y - 20 }, air);
  await page.waitForTimeout(SETTLE);
  await shot(page, dir, `${prefix}07-before-cancel`, air, grab);
  await series(page, dir, `${prefix}08-cancel-series`, () => page.keyboard.press("Escape"));
  await page.mouse.up();
  const left = await page.evaluate(() => window.__deep("af-drag-ghost").length);
  if (left) log.failures.push(`${dir}: ${left} ghost(s) left after the cancel`);
}

async function wall(browser, dark, reduced = false) {
  const dir = join(OUT, `wall-1440-${dark ? "dark" : "light"}${reduced ? "-reduced" : ""}`);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await open(browser, { width: 1440, height: 900, dark, route: "wall", reduced });
  try {
    await page.waitForFunction(() => window.__visibleIn("af-wall-picker.tray", "af-thumb.tile").length > 2, null, { timeout: 15000 });
    const tiles = await page.evaluate(() => window.__visibleIn("af-wall-picker.tray", "af-thumb.tile"));
    const slots = await page.evaluate(() => window.__visibleIn("af-wall-stage:not(.ghost)", ".slot"));
    log.notes.push(`${dir}: ${tiles.length} tiles, ${slots.length} frames on screen`);
    const slot = slots[0];
    const target = { x: slot.left + slot.width / 2, y: slot.top + slot.height * 0.4 };
    const air = { x: (tiles[1].left + target.x) / 2 + 120, y: (tiles[1].top + target.y) / 2 };
    // a picture unlike the one the frame shows, so the shots tell them apart
    await mouseDrag(page, dir, { tile: tiles[4], target, air });
    await page.waitForTimeout(600);
    await cancelDrag(page, dir, { tile: tiles[2], air });
  } finally {
    await context.close();
  }
}

async function frames(browser, dark) {
  const dir = join(OUT, `frames-1440-${dark ? "dark" : "light"}`);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await open(browser, { width: 1440, height: 900, dark, route: "frames" });
  try {
    await page.waitForFunction(() => window.__visibleIn("af-frames-tray", "af-thumb.tile").length > 1, null, { timeout: 15000 });
    // the tray sits beside the board at 1440: bring a tile and a frame on screen
    const tiles = await page.evaluate(() => window.__visibleIn("af-frames-tray", "af-thumb.tile"));
    const units = await page.evaluate(() => window.__visible("af-frame-unit"));
    log.notes.push(`${dir}: ${tiles.length} tiles, ${units.length} frames on screen`);
    if (!tiles.length || !units.length) {
      log.failures.push(`${dir}: no tile or frame on screen`);
      return;
    }
    // the row takes the picture anywhere; it glides into the frame's picture area once the pointer is near it
    const pictures = await page.evaluate(() => window.__visibleIn("af-frame-unit", "af-frame"));
    const unit = pictures[0] ?? units[0];
    const target = { x: unit.left + unit.width / 2, y: unit.top + unit.height / 2 };
    const air = { x: (tiles[0].left + target.x) / 2, y: (tiles[0].top + target.y) / 2 + 60 };
    await mouseDrag(page, dir, { tile: tiles[0], target, air });
    await page.waitForTimeout(600);
    // the send opens the activity panel over the tray: close it, then lift the next picture
    await page.mouse.click(400, 860);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    const again = await page.evaluate(() => window.__visibleIn("af-frames-tray", "af-thumb.tile"));
    await cancelDrag(page, dir, { tile: again[1], air });
  } finally {
    await context.close();
  }
}

async function library(browser, dark) {
  const dir = join(OUT, `library-1440-${dark ? "dark" : "light"}`);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await open(browser, { width: 1440, height: 900, dark, route: "library" });
  try {
    await page.waitForFunction(() => window.__visibleIn("lib-grid", "af-thumb.tile").length > 3 && window.__deep(".row[data-album]").length > 0, null, { timeout: 15000 });
    const tiles = await page.evaluate(() => window.__visibleIn("lib-grid", "af-thumb.tile"));
    // two pictures selected (ctrl click), the drag carries both
    await page.keyboard.down("ControlOrMeta");
    await page.mouse.click(tiles[0].left + tiles[0].width / 2, tiles[0].top + tiles[0].height / 2);
    await page.mouse.click(tiles[2].left + tiles[2].width / 2, tiles[2].top + tiles[2].height / 2);
    await page.keyboard.up("ControlOrMeta");
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, "00-selected.png") });
    const rows = await page.evaluate(() =>
      window
        .__deep(".row[data-album]")
        .map(window.__rect)
        .filter((r) => r.width > 4),
    );
    log.notes.push(`${dir}: ${rows.length} album rows, ${tiles.length} tiles`);
    const row = rows[0];
    const target = { x: row.left + row.width * 0.4, y: row.top + row.height / 2 };
    const air = { x: (tiles[2].left + target.x) / 2, y: tiles[2].top + 40 };
    await mouseDrag(page, dir, { tile: tiles[2], target, air });
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const again = await page.evaluate(() => window.__visibleIn("lib-grid", "af-thumb.tile"));
    await cancelDrag(page, dir, { tile: again[4], air });
  } finally {
    await context.close();
  }
}

/** A finger on the wall tablet: hold to lift, the picture floats above the finger, drop on a frame. */
async function wallTouch(browser, dark) {
  const dir = join(OUT, `wall-touch-1024-${dark ? "dark" : "light"}`);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await open(browser, { width: 1024, height: 768, dark, route: "wall", touch: true });
  try {
    await page.waitForFunction(() => window.__visibleIn("af-wall-picker.tray", "af-thumb.tile").length > 2 && window.__visibleIn("af-wall-stage:not(.ghost)", ".slot").length > 0, null, {
      timeout: 15000,
    });
    const tiles = await page.evaluate(() => window.__visibleIn("af-wall-picker.tray", "af-thumb.tile"));
    const slots = await page.evaluate(() => window.__visibleIn("af-wall-stage:not(.ghost)", ".slot"));
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const tile = tiles[4];
    const start = { x: tile.left + tile.width / 2, y: tile.top + tile.height / 2 };
    await touch("touchStart", start.x, start.y);
    await page.waitForTimeout(520);
    await shot(page, dir, "01-held-lifted", start, { u: 0.5, v: 1 }, false);
    const slot = slots[0];
    const target = { x: slot.left + slot.width / 2, y: slot.top + slot.height / 2 };
    const air = { x: (start.x + target.x) / 2 + 80, y: (start.y + target.y) / 2 };
    for (let i = 1; i <= 12; i++) await touch("touchMove", start.x + ((air.x - start.x) * i) / 12, start.y + ((air.y - start.y) * i) / 12);
    await page.waitForTimeout(SETTLE);
    const m = await shot(page, dir, "02-above-finger", air, { u: 0.5, v: 1 }, false);
    // a finger holds the picture centred, its lower edge above the touch point
    if (m?.ghost) {
      const gap = air.y - (m.box.top + m.box.height);
      const centre = m.box.left + m.box.width / 2 - air.x;
      log.notes.push(`${dir}: lower edge ${Math.round(gap)} px above the finger, centre ${Math.round(centre)} px off`);
      if (gap < 8 || Math.abs(centre) > MAX_PX) log.failures.push(`${dir}: the finger covers the picture (gap ${gap}, centre ${centre})`);
    }
    for (let i = 1; i <= 12; i++) await touch("touchMove", air.x + ((target.x - air.x) * i) / 12, air.y + ((target.y - air.y) * i) / 12);
    await page.waitForTimeout(SETTLE);
    await shot(page, dir, "03-over-frame", target, { u: 0.5, v: 1 }, false);
    await series(page, dir, "04-drop-series", () => touch("touchEnd", target.x, target.y));
    await shot(page, dir, "05-landed", null, null);
    await cdp.detach();
  } finally {
    await context.close();
  }
}

/** Reduced motion on the wall: every state still shows (lifted, in the frame, landed, home), nothing flies or scales. */
async function wallReduced(browser, dark) {
  await wall(browser, dark, true);
}

/**
 * The phone (390): the tray is the picker sheet (a frame, then "Bild wählen"). A finger holds a picture there,
 * both sheets step aside, the picture goes onto a frame on the wall and drops in; a second picture is released
 * off every frame and flies home while the sheets come back.
 */
async function phone(browser, dark) {
  const dir = join(OUT, `wall-390-${dark ? "dark" : "light"}`);
  mkdirSync(dir, { recursive: true });
  const { context, page } = await open(browser, { width: 390, height: 844, dark, route: "wall", touch: true });
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const tap = async (r) => {
    await touch("touchStart", r.left + r.width / 2, r.top + r.height / 2);
    await touch("touchEnd", 0, 0);
  };
  const FINGER = { u: 0.5, v: 1 };
  try {
    await shot(page, dir, "00-phone-wall", null, null);
    const slots = await page.evaluate(() => window.__visibleIn("af-wall-stage:not(.ghost)", ".slot"));
    if (!slots.length) {
      log.failures.push(`${dir}: no frame on the phone wall`);
      return;
    }
    // the frame's sheet, then its "Bild wählen": the picker sheet
    await tap(slots[0]);
    await page.waitForTimeout(700);
    const pick = await page.evaluate(() => window.__visibleIn("af-wall-frame-detail", "af-button.grow"));
    if (!pick.length) {
      log.failures.push(`${dir}: no "Bild wählen" in the frame's sheet`);
      return;
    }
    await tap(pick[0]);
    await page.waitForFunction(() => window.__visibleIn('af-wall-picker[layout="grid"]', "af-thumb.tile").length > 3, null, { timeout: 15000 });
    await page.waitForTimeout(600);
    await shot(page, dir, "01-picker-sheet", null, null);
    const tiles = await page.evaluate(() => window.__visibleIn('af-wall-picker[layout="grid"]', "af-thumb.tile"));
    const tile = tiles[4] ?? tiles[0];
    const start = { x: tile.left + tile.width / 2, y: tile.top + tile.height / 2 };
    await touch("touchStart", start.x, start.y);
    await page.waitForTimeout(520);
    await shot(page, dir, "02-held-lifted", start, FINGER, false);
    // the first moves: the sheets step aside and the wall shows
    const air = { x: start.x, y: start.y - 140 };
    await series(
      page,
      dir,
      "03-sheet-aside-series",
      async () => {
        for (let i = 1; i <= 10; i++) await touch("touchMove", start.x, start.y + ((air.y - start.y) * i) / 10);
      },
      500,
    );
    await shot(page, dir, "04-above-finger-wall-free", air, FINGER, false);
    const free = await page.evaluate(() => window.__visibleIn("af-wall-stage:not(.ghost)", ".slot"));
    // the frame row's cards draw the frames larger than the wall's photo: the second card takes the picture
    const cards = await page.evaluate(() => window.__visibleOf(window.__deep(".frames-here .card[data-id] af-frame")));
    const slot = cards[1] ?? cards[0] ?? free[0] ?? slots[0];
    const target = { x: slot.left + slot.width / 2, y: slot.top + slot.height * 0.45 };
    for (let i = 1; i <= 12; i++) await touch("touchMove", air.x + ((target.x - air.x) * i) / 12, air.y + ((target.y - air.y) * i) / 12);
    await page.waitForTimeout(SETTLE);
    const over = await shot(page, dir, "05-over-frame-hovering", target, FINGER, true);
    log.notes.push(`${dir}: over the frame: ${JSON.stringify(over)}`);
    await series(page, dir, "06-drop-series", () => touch("touchEnd", target.x, target.y), 1000);
    await shot(page, dir, "07-landed", null, null);

    // a second picture released off every frame: home, the sheets come back
    await page.waitForTimeout(400);
    await tap(free[0] ?? slots[0]);
    await page.waitForTimeout(700);
    await shot(page, dir, "07b-frame-sheet-again", null, null);
    const pick2 = await page.evaluate(() => window.__visibleIn("af-wall-frame-detail", "af-button.grow"));
    if (pick2.length) {
      await tap(pick2[0]);
      await page.waitForFunction(() => window.__visibleIn('af-wall-picker[layout="grid"]', "af-thumb.tile").length > 3, null, { timeout: 15000 });
      await page.waitForTimeout(600);
      const again = await page.evaluate(() => window.__visibleIn('af-wall-picker[layout="grid"]', "af-thumb.tile"));
      const t2 = again[2] ?? again[0];
      const s2 = { x: t2.left + t2.width / 2, y: t2.top + t2.height / 2 };
      await touch("touchStart", s2.x, s2.y);
      await page.waitForTimeout(520);
      const off = { x: 40, y: 700 };
      for (let i = 1; i <= 10; i++) await touch("touchMove", s2.x + ((off.x - s2.x) * i) / 10, s2.y + ((off.y - s2.y) * i) / 10);
      await page.waitForTimeout(SETTLE);
      await shot(page, dir, "08-before-release-off", off, FINGER, false);
      await series(page, dir, "09-cancel-series", () => touch("touchEnd", off.x, off.y), 800);
      await shot(page, dir, "10-sheet-back", null, null);
      const left = await page.evaluate(() => window.__deep("af-drag-ghost").length);
      if (left) log.failures.push(`${dir}: ${left} ghost(s) left after the release off the frames`);
    } else log.failures.push(`${dir}: the frame's sheet did not open a second time`);
  } finally {
    await cdp.detach().catch(() => {});
    await context.close();
  }
}

const server = await startServer(PORT);
const browser = await chromium.launch({ headless: true });
try {
  for (const dark of [false, true]) {
    for (const run of [wall, frames, library, wallTouch, phone, wallReduced].filter((r) => !args.only || args.only.split(",").includes(r.name))) {
      try {
        await run(browser, dark);
      } catch (err) {
        log.failures.push(
          `${run.name} ${dark ? "dark" : "light"}: ${String(err?.stack ?? err)
            .split("\n")
            .slice(0, 3)
            .join(" ")}`,
        );
      }
    }
  }
} catch (err) {
  log.failures.push(String(err?.stack ?? err));
} finally {
  await browser.close();
  server.close();
}
writeFileSync(join(OUT, "measure.json"), JSON.stringify(log, null, 2));
const worst = Math.max(0, ...log.shots.filter((s) => s.ghost && !["land", "back"].includes(s.phase) && s.distance !== undefined).map((s) => s.distance));
console.log(`shots ${log.shots.length}, series ${log.series.length}, worst ghost distance ${worst}px, failures ${log.failures.length}`);
for (const f of log.failures) console.log(`FAIL ${f}`);
process.exit(log.failures.length ? 1 : 0);
