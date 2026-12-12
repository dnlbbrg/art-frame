#!/usr/bin/env node
/**
 * Lab: the library tray of the Rahmen page (the area looked lost and lonely). Serves the built bundle with the mock transport inside the Home Assistant frame (?ha=1), keeps the
 * viewport at its real height (the tray is sticky and bounded to it, so a grown viewport would hide what matters),
 * shoots every state and writes the measured facts to results.json:
 *   - where the tray stands (top against the first frame row, right edge against the page header's action),
 *   - that it is bounded to the viewport and scrolls inside itself, and stays in view when the page scrolls,
 *   - the captions (never "Bild ohne Titel" / "Untitled image"), the count, the current-picture marks.
 *
 *   npm run build:lab && node lab/frames-tray.mjs --out <dir> [--port 5347] [--only name,name] [--before]
 *
 * `--before` shoots only the 1440 light German page, for a before and after pair.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5347);
const out = resolve(args.out ?? ".lab-out/frames-tray");
mkdirSync(out, { recursive: true });

/** Runs `source` in the page with `find(selector)` (deep, through every shadow root) and `all(selector)`. */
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
      const find = (sel) => all(sel)[0] ?? null;
      return new Function("find", "all", "arg", src)(find, all, a);
    },
    [source, arg],
  );

/** The box of the n-th picture of the tray. */
const tileBox = async (page, n = 0) => {
  const r = await inPanel(
    page,
    `const el = find("af-frames-tray").shadowRoot.querySelectorAll("af-thumb.tile")[arg]; if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height };`,
    n,
  );
  if (!r) throw new Error(`tray tile ${n} not found`);
  return r;
};

const hoverTile = async (page) => {
  const b = await tileBox(page, 1);
  await page.mouse.move(b.x + b.w / 2, b.y + b.h / 3);
  await page.waitForTimeout(400);
};

/** Press a tray tile and carry it onto the second frame row, holding it there for the shot. */
const dragOver = async (page) => {
  const t = await tileBox(page, 0);
  const units = await inPanel(page, `return all("af-frame-unit").map((u) => { const b = u.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });`);
  const u = units[1] ?? units[0];
  await page.mouse.move(t.x + t.w / 2, t.y + t.h / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i += 1) {
    await page.mouse.move(t.x + t.w / 2 + ((u.x + u.w * 0.2 - t.x - t.w / 2) * i) / 12, t.y + t.h / 2 + ((u.y + u.h / 2 - t.y - t.h / 2) * i) / 12);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(500);
};

/** A tablet: the tray stands under the frames; bring it into view. */
const toTray = async (page) => {
  await inPanel(page, `find("af-frames-tray").scrollIntoView({ block: "center" });`);
  await page.waitForTimeout(400);
};

/** Hold the tray's library in one state (still loading: null; failed: a cache with an error) for the shot. */
const libraryAs = async (page, cache) => {
  await inPanel(page, `const tray = find("af-frames-tray"); const store = tray.store.value; store.library = () => arg ?? undefined; tray.requestUpdate();`, cache);
  await page.waitForTimeout(300);
};

const scrollPage = async (page) => {
  await inPanel(page, `const s = find('section.layer[data-state="active"]'); s.scrollTop = s.scrollHeight;`);
  await page.waitForTimeout(400);
};

/** Scroll the page part of the way: the frame list moves on, the tray must stay stuck below the toolbar. */
const scrollPart = async (page) => {
  await inPanel(page, `const s = find('section.layer[data-state="active"]'); s.scrollTop = Math.min(420, s.scrollHeight - s.clientHeight - 200);`);
  await page.waitForTimeout(500);
};

/** Arm an untitled picture by a click: the armbar must not name it with the untitled word. */
const armUntitled = async (page) => {
  await inPanel(page, `const line = [...find("af-frames-tray").shadowRoot.querySelectorAll("af-thumb.tile .line")].find((l) => !l.classList.contains("titled")); line.closest("af-thumb").click();`);
  await page.waitForTimeout(600);
};

const scrollTray = async (page) => {
  await inPanel(page, `const s = find("af-frames-tray").shadowRoot.querySelector(".body"); s.scrollTop = s.scrollHeight; s.dispatchEvent(new Event("scroll"));`);
  await page.waitForTimeout(900);
};

const openSearch = async (page) => {
  await inPanel(page, `find("af-frames-tray").shadowRoot.querySelector(".search-toggle").shadowRoot.querySelector("button").click();`);
  await page.waitForTimeout(400);
  await page.keyboard.type("see");
  await page.waitForTimeout(900);
};

const keyboardMenu = async (page) => {
  await inPanel(page, `find("af-frames-tray").shadowRoot.querySelector("af-thumb.tile").focus();`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);
};

const album = async (page) => {
  await inPanel(page, `const r = find("af-frames-tray").shadowRoot.querySelector("af-filter-register"); r.shadowRoot.querySelectorAll("button")[1].click();`);
  await page.waitForTimeout(900);
};

const W = { 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };
const view = (width, extra = {}) => ({ width, height: W[width] ?? 900, fixture: "default", dark: false, lang: "de", ...extra });

const SHOTS = [
  ...[1024, 1280, 1440, 1920].flatMap((w) => [
    { name: `w${w}-light-de`, ...view(w) },
    { name: `w${w}-dark-de`, ...view(w, { dark: true }) },
  ]),
  { name: "w1024-strip-in-view", ...view(1024), act: toTray },
  { name: "w1440-light-en", ...view(1440, { lang: "en" }) },
  { name: "w1920-dark-en", ...view(1920, { dark: true, lang: "en" }) },
  { name: "w1024-light-en", ...view(1024, { lang: "en" }) },
  { name: "w1440-scrolled", ...view(1440), act: scrollPage },
  { name: "w1440-stuck", ...view(1440), act: scrollPart },
  { name: "w1440-armed-untitled", ...view(1440), act: armUntitled },
  { name: "w1440-tray-scrolled", ...view(1440, { fixture: "trayMany" }), act: scrollTray },
  { name: "w1440-200", ...view(1440, { fixture: "trayMany" }) },
  { name: "w1440-200-dark", ...view(1440, { fixture: "trayMany", dark: true }) },
  { name: "w1440-one", ...view(1440, { fixture: "trayOne" }) },
  { name: "w1440-three", ...view(1440, { fixture: "trayThree" }) },
  { name: "w1440-long-titles", ...view(1440, { fixture: "trayLongTitles" }) },
  { name: "w1440-empty", ...view(1440, { fixture: "nopictures" }) },
  { name: "w1440-empty-dark-en", ...view(1440, { fixture: "nopictures", dark: true, lang: "en" }) },
  { name: "w1440-loading", ...view(1440), act: (page) => libraryAs(page, null) },
  { name: "w1440-failed", ...view(1440), act: (page) => libraryAs(page, { key: "lab", images: [], cursor: null, total: null, loading: false, done: false, error: "down" }) },
  { name: "w1440-hover", ...view(1440), act: hoverTile },
  { name: "w1440-drag-over", ...view(1440), act: dragOver },
  { name: "w1440-drag-over-dark", ...view(1440, { dark: true }), act: dragOver },
  { name: "w1440-search", ...view(1440), act: openSearch },
  { name: "w1440-album", ...view(1440), act: album },
  { name: "w1440-enter", ...view(1440), act: keyboardMenu },
  { name: "w1440-one-frame-enter", ...view(1440, { fixture: "trayOneFrame" }), act: keyboardMenu },
  { name: "w1440-budget", ...view(1440, { fixture: "budget100" }) },
  { name: "w1440-nonadmin", ...view(1440, { fixture: "nonadmin" }) },
  { name: "w768-strip", width: 768, height: 1024, fixture: "default", dark: false, lang: "de", ha: false, act: toTray },
  { name: "w768-strip-dark-en", width: 768, height: 1024, fixture: "default", dark: true, lang: "en", ha: false, act: toTray },
  { name: "w390-phone", width: 390, height: 844, fixture: "default", dark: false, lang: "de", ha: false },
];

const only = args.before ? ["w1440-light-de"] : args.only ? args.only.split(",") : null;
const shots = SHOTS.filter((s) => !only || only.includes(s.name));

/** The facts of the tray on screen, measured in the page. */
const MEASURE = `
  const view = find("af-view-frames");
  const tray = find("af-frames-tray");
  const scroller = find('section.layer[data-state="active"]');
  const unit = find("af-frame-unit");
  const action = view && view.shadowRoot.querySelector("af-page-header af-button");
  if (!tray) return { tray: null, units: all("af-frame-unit").length, oldTray: !!(view && view.shadowRoot.querySelector(".tray")) };
  const r = tray.getBoundingClientRect();
  const s = scroller.getBoundingClientRect();
  const body = tray.shadowRoot.querySelector(".body");
  const captions = [...tray.shadowRoot.querySelectorAll("af-thumb.tile .line")].map((el) => el.getAttribute("data-title") || el.textContent.trim());
  return {
    layout: tray.getAttribute("layout"),
    tray: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height },
    viewport: { top: s.top, bottom: s.bottom },
    firstUnitTop: unit ? unit.getBoundingClientRect().top : null,
    headActionRight: action ? action.getBoundingClientRect().right : null,
    bodyScrolls: body ? body.scrollHeight > body.clientHeight + 1 : false,
    bodyOverflowY: body ? getComputedStyle(body).overflowY : null,
    position: getComputedStyle(tray).position,
    tiles: tray.shadowRoot.querySelectorAll("af-thumb.tile").length,
    marked: tray.shadowRoot.querySelectorAll("af-thumb.tile .mark").length,
    count: tray.shadowRoot.querySelector("af-filter-register")?.options?.[0]?.count ?? null,
    untitledCaptions: captions.filter((c) => c === "Bild ohne Titel" || c === "Untitled image").length,
    captions: captions.slice(0, 12),
    stickTop: parseFloat(getComputedStyle(tray).top) || 0,
    scrollTop: scroller.scrollTop,
    untitledLabels: [...tray.shadowRoot.querySelectorAll("af-thumb.tile")].filter((el) => /Bild ohne Titel|Untitled image/.test(el.getAttribute("label") || "")).length,
    armbar: view && view.shadowRoot.querySelector(".armbar span") ? view.shadowRoot.querySelector(".armbar span").textContent.trim() : null,
    targets: all("af-frame-unit[target]").length,
    drop: all("af-frame-unit[drop]").length,
    dialog: !!find("lib-send af-dialog[open]"),
    toast: all("af-toast").map((t) => t.shadowRoot?.textContent.trim().slice(0, 120)).filter(Boolean),
  };
`;

const server = await startServer(port);
let browser;
const results = [];
try {
  browser = await chromium.launch();
  for (const s of shots) {
    const context = await browser.newContext({
      viewport: { width: s.width, height: s.height },
      deviceScaleFactor: 1,
      colorScheme: s.dark ? "dark" : "light",
      locale: s.lang === "en" ? "en-GB" : "de-DE",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const q = new URLSearchParams({ mock: "1", fixture: s.fixture, dark: s.dark ? "1" : "0", path: "/frames", kit: "1", lang: s.lang, ...(s.ha === false ? {} : { ha: "1" }) });
    try {
      await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      if (s.act) await s.act(page);
      const facts = await inPanel(page, MEASURE);
      await page.screenshot({ path: join(out, `${s.name}.png`) });
      if (s.act === dragOver) await page.mouse.up();
      results.push({ name: s.name, fixture: s.fixture, width: s.width, height: s.height, dark: s.dark, lang: s.lang, errors, ...facts });
      console.log(s.name, JSON.stringify({ layout: facts.layout, tiles: facts.tiles, count: facts.count, untitled: facts.untitledCaptions, errors: errors.length }));
    } catch (e) {
      results.push({ name: s.name, error: String(e).split("\n")[0] });
      console.log("FAIL", s.name, String(e).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}

/**
 * Layout facts that only a real browser can prove (happy-dom has no layout): beside the board the tray's top meets
 * the first frame row at rest, it sticks below the toolbar once the page scrolls, it never ends below the visible
 * page, and the untitled word appears in no caption, no tile label and no armbar.
 */
const failures = [];
const near = (a, b) => Math.abs(a - b) <= 2;
for (const r of results) {
  if (r.error) failures.push(`${r.name}: ${r.error}`);
  if (!r.tray) continue;
  if (r.untitledCaptions || r.untitledLabels) failures.push(`${r.name}: the untitled word on a tile`);
  if (r.armbar && /Bild ohne Titel|Untitled image/.test(r.armbar)) failures.push(`${r.name}: the untitled word in the armbar`);
  if (r.layout !== "side") continue;
  if (r.position !== "sticky") failures.push(`${r.name}: position ${r.position}`);
  if (r.tray.bottom > r.viewport.bottom + 1) failures.push(`${r.name}: tray ends ${Math.round(r.tray.bottom - r.viewport.bottom)} px below the page`);
  if (r.scrollTop === 0 && r.firstUnitTop !== null && r.tiles > 0 && !near(r.tray.top, r.firstUnitTop)) failures.push(`${r.name}: tray top ${r.tray.top} vs first row ${r.firstUnitTop}`);
  if (r.name === "w1440-stuck") {
    if (!(r.scrollTop > 0)) failures.push(`${r.name}: the page did not scroll`);
    if (!near(r.tray.top, r.viewport.top + r.stickTop)) failures.push(`${r.name}: not stuck, top ${r.tray.top} vs ${r.viewport.top + r.stickTop}`);
    if (!(r.firstUnitTop < r.tray.top)) failures.push(`${r.name}: the frame list did not move past the tray`);
  }
  if (r.name === "w1440-armed-untitled" && !r.armbar) failures.push(`${r.name}: no armbar`);
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
writeFileSync(join(out, "checks.json"), JSON.stringify({ ok: failures.length === 0, failures }, null, 2));
console.log(failures.length ? `CHECKS FAILED\n${failures.join("\n")}` : "CHECKS OK");
if (failures.length) process.exitCode = 1;
