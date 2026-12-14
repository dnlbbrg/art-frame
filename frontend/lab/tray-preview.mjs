#!/usr/bin/env node
/**
 * Lab: the enlarge control of a library tray tile and the large preview it opens (Rahmen page, demo fixture).
 *
 *   npm run build:lab && node lab/tray-preview.mjs --out <dir> [--port 5391]
 *
 * Shoots the hovered tile at 1440 px, the open preview at 1440 and 390 px, and the preview one step on. Measures in the
 * browser: the hit area of the control (probed with elementFromPoint), that it does not overlap the caption, and that
 * the picture sits inside the viewport. Writes results.json and checks.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5391);
const out = resolve(args.out ?? ".lab-out/tray-preview");
mkdirSync(out, { recursive: true });

const inPanel = (page, source, arg) =>
  page.evaluate(
    ([src, a]) => {
      const walk = (root, sel, acc) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel)) acc.push(el);
          if (el.shadowRoot) walk(el.shadowRoot, sel, acc);
        }
        return acc;
      };
      const panel = document.querySelector("artframe-studio-panel").shadowRoot;
      const all = (sel) => walk(panel, sel, []);
      return new Function("find", "all", "arg", src)((sel) => all(sel)[0] ?? null, all, a);
    },
    [source, arg],
  );

const box = (page, n) =>
  inPanel(
    page,
    `const el = find("af-frames-tray").shadowRoot.querySelectorAll(".cell[data-id] .enlarge")[arg]; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height };`,
    n,
  );

/** Facts of the enlarge control of tile n: its box, its probed hit area, the caption's box. */
const control = (page, n) =>
  inPanel(
    page,
    `const tray = find("af-frames-tray").shadowRoot;
     const cell = tray.querySelectorAll(".cell[data-id]")[arg];
     const btn = cell.querySelector(".enlarge");
     const b = btn.getBoundingClientRect();
     const cap = cell.querySelector(".line").getBoundingClientRect();
     const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
     const hits = (dx, dy) => { const e = tray.elementFromPoint(cx + dx, cy + dy); return !!e && (e === btn || btn.contains(e)); };
     // the 44 px hit area: probe just inside each edge of a 44 px square around the centre
     const probe = [[-21, 0], [21, 0], [0, -21], [0, 21]].every(([dx, dy]) => hits(dx, dy));
     return { box: { w: b.width, h: b.height }, hitProbe44: probe, overlapsCaption: !(b.bottom <= cap.top || b.top >= cap.bottom || b.right <= cap.left || b.left >= cap.right),
       opacity: getComputedStyle(btn).opacity, radius: getComputedStyle(btn.shadowRoot.querySelector('button')).borderRadius, round: btn.getBoundingClientRect().width === btn.shadowRoot.querySelector('button').getBoundingClientRect().width, insideCell: cell.contains(btn), insideThumb: !!cell.querySelector("af-thumb .enlarge") };`,
    n,
  );

const previewFacts = (page) =>
  inPanel(
    page,
    `const p = find("af-tray-preview"); if (!p) return null;
     const img = p.shadowRoot.querySelector("img"); const r = img.getBoundingClientRect();
     const layer = p.shadowRoot.querySelector(".layer");
     const btn = (sel) => { const b = p.shadowRoot.querySelector(sel).getBoundingClientRect(); return { w: b.width, h: b.height, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; };
     return { img: { x: r.x, y: r.y, w: r.width, h: r.height, natural: [img.naturalWidth, img.naturalHeight], fit: getComputedStyle(img).objectFit },
       ground: getComputedStyle(layer).backgroundColor,
       fitsViewport: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
       viewport: [innerWidth, innerHeight], title: p.shadowRoot.querySelector(".title").textContent.trim(),
       source: p.shadowRoot.querySelector(".source")?.textContent.trim() ?? null, count: p.shadowRoot.querySelector(".count").textContent.trim(),
       scrim: getComputedStyle(layer).backgroundImage,
       bar: (() => { const f = p.shadowRoot.querySelector('.figure').getBoundingClientRect(), b = p.shadowRoot.querySelector('.bar').getBoundingClientRect(); return { figure: [f.x, f.y, f.width, f.height], bar: [b.x, b.y, b.width, b.height], imgBottom: r.bottom }; })(), pick: btn(".pick"), close: btn(".close"), prev: btn(".prev"), next: btn(".next") };`,
  );

const server = await startServer(port);
let browser;
const results = {};
const failures = [];
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: "de-DE", hasTouch: false });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const q = new URLSearchParams({ mock: "1", fixture: "default", dark: "0", path: "/frames", kit: "1", lang: "de", ha: "1" });
  await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);

  // 1. the control on a hovered tile
  const at = await box(page, 1);
  await page.mouse.move(at.x - 14, at.y + 60);
  await page.waitForTimeout(400);
  results.hover = await control(page, 1);
  results.idleOther = await control(page, 3);
  await page.screenshot({ path: join(out, "01-tray-hover-1440.png") });

  // 2. the preview open
  await page.mouse.click(at.x + at.w / 2, at.y + at.h / 2);
  await page.waitForTimeout(700);
  results.open1440 = await previewFacts(page);
  await page.screenshot({ path: join(out, "02-preview-1440.png") });

  // 3. one step on
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(500);
  results.step = await previewFacts(page);
  await page.screenshot({ path: join(out, "03-preview-next-1440.png") });

  // 4. the same preview on a phone. The tray has no place on a phone (its "Bild wählen" path is another one), so the
  // element is mounted on the page with the items the open preview holds, then the viewport is made 390 px wide.
  await page.evaluate(() => {
    const walk = (root, acc) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-tray-preview") acc.push(el);
        if (el.shadowRoot) walk(el.shadowRoot, acc);
      }
      return acc;
    };
    const open = walk(document.querySelector("artframe-studio-panel").shadowRoot, [])[0];
    window.__items = open.items;
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const copy = document.createElement("af-tray-preview");
    copy.items = window.__items;
    copy.start = 1;
    copy.id = "phone-copy";
    document.querySelector("artframe-studio-panel").shadowRoot.append(copy);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  results.open390 = await page.evaluate(() => {
    const p = document.querySelector("artframe-studio-panel").shadowRoot.getElementById("phone-copy");
    const img = p.shadowRoot.querySelector("img");
    const r = img.getBoundingClientRect();
    const btn = (sel) => {
      const b = p.shadowRoot.querySelector(sel).getBoundingClientRect();
      return { w: b.width, h: b.height, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight };
    };
    return {
      img: { x: r.x, y: r.y, w: r.width, h: r.height },
      ground: getComputedStyle(p.shadowRoot.querySelector(".layer")).backgroundColor,
      fitsViewport: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      viewport: [innerWidth, innerHeight],
      pick: btn(".pick"),
      close: btn(".close"),
      prev: btn(".prev"),
      next: btn(".next"),
    };
  });
  await page.screenshot({ path: join(out, "04-preview-390.png") });
  await page.evaluate(() => document.querySelector("artframe-studio-panel").shadowRoot.getElementById("phone-copy").remove());

  // 5. Escape closes and focus returns to the enlarge button that opened it
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  await page.mouse.click(at.x + at.w / 2, at.y + at.h / 2);
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  results.afterEscape = await inPanel(
    page,
    `const tray = find("af-frames-tray").shadowRoot; const btn = tray.querySelectorAll(".cell[data-id] .enlarge")[1];
     return { previewOpen: !!tray.querySelector("af-tray-preview"), focusOnOpener: btn.shadowRoot.activeElement === btn.shadowRoot.querySelector("button") };`,
  );
  results.errors = errors;

  const h = results.hover;
  if (!h.hitProbe44) failures.push("hit area is below 44 px");
  if (h.overlapsCaption) failures.push("the control overlaps the caption");
  if (h.insideThumb || !h.insideCell) failures.push("the control is not a sibling of the thumb");
  if (!/50%|^\d+(\.\d+)?px$/.test(h.radius) || (h.radius.endsWith("px") && parseFloat(h.radius) < h.box.w / 2 - 1)) failures.push(`the control is not round: ${h.radius}`);
  if (h.opacity !== "1") failures.push("the control is not visible on hover");
  if (results.idleOther.opacity !== "0") failures.push("the control shows on an idle tile with a fine pointer");
  for (const k of ["open1440", "step", "open390"]) {
    if (!results[k]) failures.push(`${k}: no preview`);
    else if (!results[k].fitsViewport) failures.push(`${k}: the picture leaves the viewport`);
    else if (!/^rgb\(0, 0, 0\)$/.test(results[k].ground)) failures.push(`${k}: the ground is not opaque black (${results[k].ground})`);
  }
  if (results.step?.count === results.open1440?.count) failures.push("the step did not change the picture");
  if (results.afterEscape.previewOpen || !results.afterEscape.focusOnOpener) failures.push("Escape did not close and refocus");
  if (errors.length) failures.push(`${errors.length} console errors`);
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
writeFileSync(join(out, "checks.json"), JSON.stringify({ ok: failures.length === 0, failures }, null, 2));
console.log(failures.length ? `CHECKS FAILED\n${failures.join("\n")}` : "CHECKS OK");
if (failures.length) process.exitCode = 1;
