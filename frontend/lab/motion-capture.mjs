#!/usr/bin/env node
/**
 * Motion lab: records the page and tab changes of the panel in the harness (mock mode) with CDP
 * screencast frames plus an in-page rAF sampler of the router outlet's layers, and writes contact
 * sheets, measure.json (blank frames, timings, indicator end positions, budget verdicts) and, with --baseline, before and after sheets side by side. It also opens and
 * closes a bottom sheet (with a drag dismiss), a side sheet and a confirm dialog and holds them to
 * the sheet budgets (first pixels, settle, frame gaps, a scrim over the whole panel from the first frame).
 * Every change also fails on what looks jerky: a frame where the whole panel dips
 * to white or blank, two pages or two toolbar titles at once, an old page that comes back, and any
 * layout shift (motion-checks.mjs).
 *
 *   npm run build:lab && node lab/motion-capture.mjs --port 5332 --out <dir> [--baseline <dir with measure.json and sheets/>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { loadavg } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";
import { PROBE } from "./motion-probe.mjs";
import { clsOf, DIP, doubleExposures, frameStats, GHOST_LIMIT, GHOST_PX, ghostMax, ghostScores, panelDips, pixelGhosts, scrollJumps, sheetSummary, shrink } from "./motion-checks.mjs";

const HELPERS = { dip: JSON.stringify(DIP), ghostPx: JSON.stringify(GHOST_PX), fns: [frameStats, panelDips, shrink, ghostScores, pixelGhosts].map(String).join("\n") };

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const PORT = Number(args.port ?? 5332);
const OUT = resolve(args.out ?? ".lab-out/motion");
const SHEETS = join(OUT, "sheets");
const BASELINE = args.baseline ? resolve(args.baseline) : null;
const WINDOW_MS = 900; // recorded after the click; sheets show every new frame inside it
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(SHEETS, { recursive: true });

/** Find the element a path of selectors points at, descending into shadow roots, only in shown layers. */
const FIND = ({ path, pick, text, anywhere }) => {
  const { deepAll, visible: inView } = window.__probe;
  // setup steps may reach below the fold (they scroll the element into view before clicking)
  const visible = anywhere
    ? (e) => {
        const r = e.getBoundingClientRect();
        return r.width >= 1 && r.height >= 1;
      }
    : inView;
  // each step looks in the element before it: its shadow tree and its light children (slotted triggers)
  let scopes = [document.querySelector("artframe-studio-panel").shadowRoot];
  let el = null;
  for (let i = 0; i < path.length; i += 1) {
    const all = scopes
      .flatMap((scope) => deepAll(scope, path[i]))
      .filter(visible)
      .filter((e) => i < path.length - 1 || !text || text.some((x) => (e.textContent ?? "").includes(x)));
    const last = i === path.length - 1;
    const p = last ? (pick ?? 0) : 0;
    el = p === "last" ? all.at(-1) : p === "last2" ? all.at(-2) : all[p];
    if (!el) return `missing ${path[i]} (${all.length} found)`;
    scopes = el.shadowRoot ? [el.shadowRoot, el] : [el];
  }
  return el;
};

/* ------------------------------------------------------------------ transitions (same set as the baseline) */
const nav = (id) => ({ path: ["af-toolbar", "af-segmented-nav", `a[href$="/${id}"]`] });
const bottom = (id) => ({ path: ["af-bottom-nav", `a[href$="/${id}"]`] });
const settingsBtn = { path: ["af-toolbar", 'af-icon-button[icon="settings"]'] };
const card = { path: ["af-view-frames", "af-frame-unit", "a.hang"] };
// wide and medium: the detail's own back link; narrow has none, its back chevron sits in the shell
// toolbar where the menu button was (frame-detail.ts backInToolbar, views/mobile/chrome.ts)
const back = { path: ["af-frame-detail", "a.back"] };
const toolbarBack = { path: ["af-toolbar", "af-icon-button.back"] };

/* sheets and dialogs: the opener is clicked like a page link, Escape and a drag close them */
const escape = async (page) => page.keyboard.press("Escape");
const menuOpen = async (page) => {
  await clickPath(page, { path: ["af-frame-detail", "af-menu", "af-icon-button"], anywhere: true });
  await page.waitForTimeout(500);
};
const picker = { path: ["af-frame-detail", "af-button[variant=primary]"] };
const reveal = (target) => async (page) => {
  await page.evaluate(
    ({ t, FIND }) => {
      const el = (0, eval)(`(${FIND})`)({ ...t, anywhere: true });
      if (typeof el !== "string") el.scrollIntoView({ block: "center" });
    },
    { t: target, FIND: FIND.toString() },
  );
  await page.waitForTimeout(300);
};
const pickerOpen = async (page) => {
  await clickPath(page, { ...picker, anywhere: true });
  await page.waitForTimeout(900);
};
/**
 * A person's swipe down on the open bottom sheet's grip, 12 moves of 30 px, still holding it: the
 * measured step is letting go (`release`), so the drag's own length is not counted.
 */
const dragHold = async (page) => {
  await pickerOpen(page);
  const at = await page.evaluate(() => {
    const sheet = window.__probe
      .deepAll(document.querySelector("artframe-studio-panel").shadowRoot, "af-sheet, af-dialog")
      .filter((el) => el.open)
      .at(-1);
    const grip = sheet?.shadowRoot?.querySelector(".grip");
    if (!grip) return "missing an open sheet's .grip";
    const r = grip.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + 12 };
  });
  if (typeof at === "string") throw new Error(at);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i += 1) {
    await page.mouse.move(at.x, at.y + i * 30);
    await page.waitForTimeout(12);
  }
};
const release = async (page) => page.mouse.up();

// kind: sibling page, push, pop or tab (budgets below)
const DESKTOP = [
  { name: "page-wall-to-frames", kind: "page", target: nav("frames") },
  { name: "page-frames-to-library", kind: "page", target: nav("library"), preScroll: 300 },
  { name: "page-library-to-schedules", kind: "page", target: nav("schedules"), preScroll: 300 },
  { name: "page-schedules-to-activity", kind: "page", target: nav("activity"), preScroll: 300 },
  { name: "page-activity-to-settings", kind: "page", target: settingsBtn, preScroll: 300 },
  { name: "page-settings-to-wall", kind: "page", target: nav("wall"), preScroll: 300 },
  { name: "page-wall-to-frames-warm", kind: "page", target: nav("frames") },
  { name: "frames-list-to-detail", kind: "push", target: card },
  { name: "frames-detail-to-list", kind: "pop", target: back },
  { name: "page-frames-to-library-warm", kind: "page", target: nav("library") },
  { name: "library-tab-all-to-album", kind: "tab", target: { path: ["lib-rail", "button.main"], pick: 1 }, preScroll: 300 },
  { name: "library-tab-album-to-imports", kind: "tab", target: { path: ["lib-rail", "button.main"], pick: "last2" } },
  { name: "library-tab-to-trash", kind: "tab", target: { path: ["lib-rail", "button.main"], pick: "last" } },
  { name: "library-tab-trash-to-all", kind: "tab", target: { path: ["lib-rail", "button.main"], pick: 0 } },
  { name: "page-library-to-schedules-warm", kind: "page", target: nav("schedules") },
  { name: "page-schedules-to-wall-warm", kind: "page", target: nav("wall") },
  { name: "wall-tab-place-1-to-2", kind: "tab", target: { path: ["af-wall-tabs", "button.tab"], pick: 1 } },
  { name: "wall-tab-place-2-to-1", kind: "tab", target: { path: ["af-wall-tabs", "button.tab"], pick: 0 } },
  { name: "sheet-side-open", kind: "sheet", opening: true, route: "/frames/AA0000000003", setup: menuOpen, target: { path: ["af-frame-detail", "af-menu", ".item"], text: ["Rahmeneinstellungen"] } },
  { name: "sheet-side-close", kind: "sheet", act: escape },
  {
    name: "dialog-confirm-open",
    kind: "sheet",
    opening: true,
    route: "/frames/AA0000000003",
    setup: menuOpen,
    target: { path: ["af-frame-detail", "af-menu", ".item"], text: ["Ältestes Bild vom Rahmen löschen"] },
  },
  { name: "dialog-confirm-close", kind: "sheet", act: escape },
];

const MOBILE = [
  { name: "m-page-wall-to-frames", kind: "page", target: bottom("frames") },
  { name: "m-page-frames-to-library", kind: "page", target: bottom("library"), preScroll: 300 },
  { name: "m-page-library-to-schedules", kind: "page", target: bottom("schedules"), preScroll: 300 },
  { name: "m-page-schedules-to-activity", kind: "page", target: bottom("activity"), preScroll: 300 },
  { name: "m-page-activity-to-settings", kind: "page", target: settingsBtn, preScroll: 300 },
  { name: "m-page-settings-to-wall", kind: "page", target: bottom("wall"), preScroll: 300 },
  { name: "m-page-wall-to-frames-warm", kind: "page", target: bottom("frames") },
  { name: "m-frames-list-to-detail", kind: "push", target: card },
  { name: "m-frames-detail-to-list", kind: "pop", target: toolbarBack },
  { name: "m-page-frames-to-schedules-warm", kind: "page", target: bottom("schedules") },
  { name: "m-page-schedules-to-wall-warm", kind: "page", target: bottom("wall") },
  { name: "m-wall-tab-place-1-to-2", kind: "tab", target: { path: ["af-wall-tabs", "button.tab"], pick: 1 } },
  { name: "m-wall-tab-place-2-to-1", kind: "tab", target: { path: ["af-wall-tabs", "button.tab"], pick: 0 } },
  { name: "m-sheet-picker-open", kind: "sheet", opening: true, route: "/frames/AA0000000003", setup: reveal(picker), target: picker },
  { name: "m-sheet-picker-close", kind: "sheet", act: escape },
  { name: "m-sheet-picker-drag-dismiss", kind: "sheet", route: "/frames/AA0000000003", setup: dragHold, act: release },
];

// medium (768): the detail keeps its own back link, so the pop runs through a.back as on desktop
const MEDIUM = [
  { name: "md-frames-list-to-detail", kind: "push", route: "/frames", target: card },
  { name: "md-frames-detail-to-list", kind: "pop", target: back },
];

const ALL_VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, cpu: 1, list: DESKTOP, thumb: 480 },
  { name: "medium", width: 768, height: 1024, cpu: 1, list: MEDIUM, thumb: 320 },
  { name: "mobile", width: 390, height: 844, cpu: 4, list: MOBILE, thumb: 240, mobile: true },
];

// --only mobile|desktop and --filter <part of a transition name> shorten a run while working on one change
const VIEWPORTS = ALL_VIEWPORTS.filter((vp) => !args.only || vp.name === args.only).map((vp) => ({ ...vp, list: vp.list.filter((tr) => !args.filter || tr.name.includes(args.filter)) }));

// settled budgets (desktop; mobile +80 ms); the first new content shows warm, then cold;
// a sheet or dialog settles within --af-dur-slow (280 ms) plus 80, on every width, and never drops a frame over 50 ms
const SETTLE = { page: 320, push: 380, pop: 380, tab: 260, sheet: 280 };
// CLS: a page, tab or sheet change moves nothing under the reader (a 444 px side sheet shift once passed under the old 0.1 limit)
const budgetFor = (vp, kind) =>
  kind === "sheet"
    ? { settledMs: SETTLE.sheet + 80, firstPixelsMs: 100, maxFrameGapMs: 50, cls: 0, ghost: GHOST_LIMIT }
    : { settledMs: SETTLE[kind] + (vp.mobile ? 80 : 0), firstContentWarmMs: 100, firstContentColdMs: vp.mobile ? 200 : 150, maxFrameGapMs: vp.mobile ? 50 : 34, cls: 0, ghost: GHOST_LIMIT };

/** Click the element a FIND path names (a programmatic click, like the measured ones), for unmeasured setup steps. */
async function clickPath(page, target) {
  const found = await page.evaluate(
    ({ t, FIND }) => {
      const el = (0, eval)(`(${FIND})`)(t);
      if (typeof el === "string") return el;
      el.scrollIntoView({ block: "nearest" });
      el.click();
      return null;
    },
    { t: target, FIND: FIND.toString() },
  );
  if (found) throw new Error(found);
}

/** Load the harness at `path` and wait until the page shows and settled. */
async function open(page, path) {
  await page.goto(`http://127.0.0.1:${PORT}/?mock=1&dark=0&lang=de&path=${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !!window.__probe.activeLayer()?.querySelector(".column > :not(af-skeleton-gate)"), null, { timeout: 10000 });
  await page.waitForTimeout(1500);
}

/* ------------------------------------------------------------------ sheet page: decode, diff, compose */
const SHEET = async ({ frames, title, cols, thumbW, blankTop, blankBottom, helpers }) => {
  // the gate's own frame stats and dip check (motion-checks.mjs), handed in as source: this runs in the sheet page
  const { frameStats, panelDips, shrink, ghostScores, pixelGhosts, GHOST_PX } = (0, eval)(
    `(() => { const DIP = ${helpers.dip}; const GHOST_PX = ${helpers.ghostPx}; ${helpers.fns}; return { frameStats, panelDips, shrink, ghostScores, pixelGhosts, GHOST_PX }; })()`,
  );
  const load = (b64) =>
    new Promise((ok) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.src = `data:image/jpeg;base64,${b64}`;
    });
  const imgs = [];
  for (const f of frames) imgs.push(await load(f.data));
  const w = imgs[0]?.naturalWidth ?? 10,
    h = imgs[0]?.naturalHeight ?? 10;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  let prev = null;
  const stats = [];
  const grids = [];
  for (const img of imgs) {
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, w, h).data;
    let changed = 0,
      n = 0,
      sum = 0,
      sum2 = 0,
      cn = 0;
    const sw = Math.ceil(w / 2),
      sh = Math.ceil(h / 2);
    const lums = new Float32Array(sw * sh);
    const y0 = Math.floor(h * blankTop),
      y1 = Math.floor(h * blankBottom);
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4;
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (prev && Math.abs(d[i] - prev[i]) + Math.abs(d[i + 1] - prev[i + 1]) + Math.abs(d[i + 2] - prev[i + 2]) > 24) changed += 1;
        n += 1;
        lums[(y / 2) * sw + x / 2] = lum;
        if (y >= y0 && y < y1) {
          sum += lum;
          sum2 += lum * lum;
          cn += 1;
        }
      }
    }
    const mean = sum / cn;
    const sd = Math.sqrt(Math.max(0, sum2 / cn - mean * mean));
    stats.push({ changed: prev ? Math.round((changed / n) * 1000) / 10 : 0, contentSd: Math.round(sd * 10) / 10, ...frameStats(lums, sw, sh) });
    grids.push(shrink(lums, sw, sh, GHOST_PX.width));
    prev = d;
  }
  const dips = panelDips(frames.map((f, k) => ({ t: f.t, ...stats[k] })));
  // ghost double exposure on screen: the page before and the page after drawn at once (pixels, not layer weights)
  const grid = frames.map((f, k) => ({ t: f.t, ...grids[k] }));
  const ghostPx = { frames: pixelGhosts(grid), scores: ghostScores(grid) };
  const scale = thumbW / w;
  const tw = Math.round(w * scale),
    th = Math.round(h * scale);
  const rows = Math.ceil(imgs.length / cols);
  const lab = 22,
    pad = 6,
    head = 34;
  const sheet = document.createElement("canvas");
  sheet.width = cols * (tw + pad) + pad;
  sheet.height = head + rows * (th + lab + pad) + pad;
  const s = sheet.getContext("2d");
  s.fillStyle = "#333";
  s.fillRect(0, 0, sheet.width, sheet.height);
  s.fillStyle = "#fff";
  s.font = "bold 18px sans-serif";
  s.fillText(title, pad, 24);
  imgs.forEach((img, k) => {
    const x = pad + (k % cols) * (tw + pad),
      y = head + Math.floor(k / cols) * (th + lab + pad);
    const st = stats[k],
      f = frames[k];
    s.fillStyle = st.contentSd < 4 || dips.includes(f.t) || ghostPx.frames.includes(f.t) ? "#c33" : st.changed > 0.5 ? "#2a6" : "#555";
    s.fillRect(x, y, tw, lab);
    s.fillStyle = "#fff";
    s.font = "13px monospace";
    s.fillText(`${f.t}ms  Δ${st.changed}%  sd${st.contentSd}/${st.fullSd}`, x + 4, y + 15);
    s.drawImage(img, x, y + lab, tw, th);
  });
  return { png: sheet.toDataURL("image/png").split(",")[1], stats, ghostPx };
};

/** Baseline sheet above the new one, labelled, as one PNG. */
const PAIR = async ({ a, b }) => {
  const load = (b64) =>
    new Promise((ok) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.src = `data:image/png;base64,${b64}`;
    });
  const [ia, ib] = [await load(a), await load(b)];
  const lab = 30;
  const c = document.createElement("canvas");
  c.width = Math.max(ia.width, ib.width);
  c.height = ia.height + ib.height + 2 * lab;
  const s = c.getContext("2d");
  s.fillStyle = "#111";
  s.fillRect(0, 0, c.width, c.height);
  s.fillStyle = "#fc6";
  s.font = "bold 20px sans-serif";
  s.fillText("BEFORE (baseline)", 8, 22);
  s.drawImage(ia, 0, lab);
  s.fillText("AFTER (this build)", 8, ia.height + lab + 22);
  s.drawImage(ib, 0, ia.height + 2 * lab);
  return c.toDataURL("image/png").split(",")[1];
};

/* ------------------------------------------------------------------ run */
const server = await startServer(PORT);
let browser;
const measure = { generatedAt: new Date().toISOString(), method: {}, transitions: [] };
try {
  browser = await chromium.launch();
  const sheetCtx = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const sheetPage = await sheetCtx.newPage();
  await sheetPage.setContent("<html><body></body></html>");
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, locale: "de-DE", hasTouch: !!vp.mobile, isMobile: !!vp.mobile });
    await context.addInitScript(PROBE);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const requests = [];
    page.on("request", (r) => requests.push({ at: Date.now(), url: r.url().replace(/^https?:\/\/[^/]+/, "") }));
    await open(page, "/wall");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: vp.cpu });
    for (const tr of vp.list) {
      const rec = { viewport: vp.name, cpu: vp.cpu, name: tr.name, kind: tr.kind, load: Math.round(loadavg()[0] * 10) / 10 };
      try {
        if (tr.route) await open(page, tr.route);
        if (tr.setup) await tr.setup(page);
        if (tr.preScroll) {
          await page.evaluate((y) => {
            const l = window.__probe.activeLayer();
            if (l) l.scrollTop = y;
          }, tr.preScroll);
          await page.waitForTimeout(200);
        }
        if (tr.target) {
          const found = await page.evaluate(
            ({ t, FIND }) => {
              const el = (0, eval)(`(${FIND})`)(t);
              if (typeof el === "string") return el;
              window.__target = el;
              return null;
            },
            { t: tr.target, FIND: FIND.toString() },
          );
          if (found) throw new Error(found);
        }
        const frames = [];
        const onFrame = (ev) => {
          frames.push({ ts: ev.metadata.timestamp * 1000, data: ev.data });
          cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => {});
        };
        cdp.on("Page.screencastFrame", onFrame);
        await cdp.send("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: vp.width, maxHeight: vp.height, everyNthFrame: 1 });
        await page.waitForTimeout(250);
        const reqFrom = requests.length;
        const clickWall = tr.target
          ? await page.evaluate(() => {
              window.__probe.start();
              window.__target.click();
              return window.__wall0;
            })
          : await page.evaluate(() => {
              window.__probe.start();
              return window.__wall0;
            });
        if (tr.act) await tr.act(page);
        await page.waitForTimeout(WINDOW_MS + 150);
        const probe = await page.evaluate(() => window.__probe.stop());
        await cdp.send("Page.stopScreencast");
        cdp.off("Page.screencastFrame", onFrame);
        await page.waitForTimeout(700);
        // the last frame before the click is the first tile
        const before = frames.filter((f) => f.ts < clickWall);
        const after = frames.filter((f) => f.ts >= clickWall && f.ts <= clickWall + WINDOW_MS);
        const seq = [...(before.length ? [before.at(-1)] : []), ...after].map((f) => ({ t: Math.round(f.ts - clickWall), data: f.data }));
        const sheet = await sheetPage.evaluate(
          `(${SHEET.toString()})(${JSON.stringify({ frames: seq, title: `${vp.name} ${tr.name}  (cpu x${vp.cpu}, ${seq.length - 1} new frames in ${WINDOW_MS} ms, load ${loadavg()[0].toFixed(1)}; sd content/panel; red = blank or panel dip, green = >0.5% pixels changed)`, cols: vp.mobile ? 8 : 5, thumbW: vp.thumb, blankTop: vp.mobile ? 0.1 : 0.12, blankBottom: vp.mobile ? 0.85 : 0.95, helpers: HELPERS })})`,
        );
        writeFileSync(join(SHEETS, `${vp.name}-${tr.name}.png`), Buffer.from(sheet.png, "base64"));
        rec.frames = seq.map((f, i) => ({ t: f.t, ...sheet.stats[i] }));
        // a modal sheet or dialog fades over a page that stays (no second page), a tab changes in place: no ghost check there
        rec.ghostPx = tr.kind === "tab" ? null : sheet.ghostPx;
        const reqs = requests
          .slice(reqFrom)
          .map((r) => ({ t: r.at - clickWall, url: r.url }))
          .filter((r) => r.t <= WINDOW_MS + 200);
        rec.chunkLoads = reqs.filter((r) => r.url.includes("/chunks/")).map((c) => `${c.url.split("/").pop()}@${c.t}ms`);
        rec.layoutShifts = probe.shifts;
        rec.longTasks = probe.long;
        rec.commitTap = probe.tap;
        rec.samples = probe.samples;
        rec.summary = summarize(rec);
        if (tr.kind === "sheet") rec.summary.sheet = sheetSummary(rec.samples, !!tr.opening);
        rec.verdict = verdict(rec, budgetFor(vp, tr.kind));
      } catch (err) {
        rec.error = String(err?.message ?? err);
      }
      measure.transitions.push(rec);
      console.log(vp.name, tr.name, rec.error ?? JSON.stringify(rec.verdict));
    }
    measure[`${vp.name}Errors`] = errors.slice(0, 20);
    await context.close();
  }
  measure.method = {
    window: `${WINDOW_MS} ms after a programmatic click (element.click(), so layout shifts count with hadRecentInput=false)`,
    frames: "CDP Page.startScreencast, every compositor frame, timestamp relative to the click; first sheet tile is the last frame before the click",
    samples: "requestAnimationFrame sampler: router outlet layers (key, state, opacity, z-index, scrollTop), skeletons, toolbar title, indicator geometry and its offset to the current item",
    cpu: "desktop unthrottled, mobile CPU x4",
    blank: "content area luminance standard deviation < 4 on the frame",
    panelDips: "whole panel luminance sd below 15, or below 40 % of the rest contrast (lower of the frame before the click and the last frame)",
    pixelGhost:
      "frames (shrunk to GHOST_PX.width columns) that show at least GHOST_PX.limit of the edges only the frame before the click had and of the edges only the last frame has, at their places (page, push, pop and non-modal sheet changes)",
    doubleExposure: "two toolbar titles above 0.05 opacity in one sample, or a leaving layer fading to 0 that rests visible (the compositor shows it when the fade ends before the outlet hides it)",
    load: "load average (1 min) of the machine at each transition, in rec.load and the sheet title",
    commitTap: "page changes: in the first frame after the click, a hit test at the old page's centre must not land in the old page's layer (it turns inert only after that frame painted)",
    settled: "last frame with more than 0.5 % changed pixels; budgets page 320, push and pop 380, tab 260 ms, mobile +80 ms",
    ghost: "max over the samples of the weaker page's visible weight while two layers show (0 = never two pages at once, 0.5 = an even cross-fade)",
    indicatorEnd: "rule offset to its current item in the last sample: dx, dw in px for width rules, cx (centre) for the bottom navigation",
  };
  measure.totals = {
    transitions: measure.transitions.length,
    errors: measure.transitions.filter((r) => r.error).length,
    blankFrames: measure.transitions.reduce((a, r) => a + (r.summary?.blankFramesMs.length ?? 0), 0),
    panelDips: measure.transitions.reduce((a, r) => a + (r.summary?.panelDipsMs.length ?? 0), 0),
    doubleExposures: measure.transitions.filter((r) => r.summary?.doubleExposures.length).map((r) => `${r.viewport}-${r.name}`),
    pixelGhosts: measure.transitions.filter((r) => r.summary?.pixelGhostsMs.length).map((r) => `${r.viewport}-${r.name}`),
    load: loadavg().map((v) => Math.round(v * 10) / 10),
    overBudget: measure.transitions.filter((r) => r.verdict && !r.verdict.pass).map((r) => `${r.viewport}-${r.name}: ${r.verdict.fails.join("; ")}`),
  };

  if (BASELINE && existsSync(join(BASELINE, "measure.json"))) {
    const base = JSON.parse(readFileSync(join(BASELINE, "measure.json"), "utf8"));
    const pairs = join(OUT, "side-by-side");
    mkdirSync(pairs, { recursive: true });
    measure.compare = [];
    for (const rec of measure.transitions) {
      const old = base.transitions.find((b) => b.viewport === rec.viewport && b.name === rec.name);
      const pick = (s) =>
        s && {
          blankFrames: s.blankFramesMs?.length ?? null,
          firstChangeMs: s.firstVisualChangeMs,
          settledMs: s.lastVisualChangeMs,
          newContentVisibleMs: s.newContentVisibleMs,
          maxFrameGapMs: s.maxFrameGapMs,
          cls: s.cls,
        };
      measure.compare.push({ transition: `${rec.viewport}-${rec.name}`, before: pick(old?.summary), after: pick(rec.summary) });
      const file = `${rec.viewport}-${rec.name}.png`;
      if (!old || rec.error || !existsSync(join(BASELINE, "sheets", file))) continue;
      const png = await sheetPage.evaluate(
        `(${PAIR.toString()})(${JSON.stringify({ a: readFileSync(join(BASELINE, "sheets", file)).toString("base64"), b: readFileSync(join(SHEETS, file)).toString("base64") })})`,
      );
      writeFileSync(join(pairs, file), Buffer.from(png, "base64"));
    }
  }
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
}
writeFileSync(join(OUT, "measure.json"), JSON.stringify(measure, null, 1));
console.log(JSON.stringify(measure.totals, null, 1));

function summarize(rec) {
  const s = rec.samples ?? [];
  const pre = s[0] ?? {};
  const fin = s.at(-1) ?? {};
  const fr = rec.frames ?? [];
  const firstChange = fr.find((f, i) => i > 0 && f.changed > 0.5)?.t ?? null;
  const lastChange = [...fr].reverse().find((f) => f.changed > 0.5 && f.t >= 0)?.t ?? null;
  const blank = fr.filter((f) => f.t >= 0 && f.contentSd < 4).map((f) => f.t);
  // new page shown: the incoming layer is on top and visible, or (pop) the top layer above it fades
  const pageChange = pre.key !== fin.key;
  // a page sliding in counts once a tenth of it is on screen; a page sliding out once a tenth is uncovered
  const slid = (px, x) => px !== null && px !== undefined && x.w && Math.abs(px) >= 0.1 * x.w;
  const shown = (x) => x.key === fin.key && (x.outKey === null || (x.inZ > x.outZ ? x.inOp > 0.05 && !(x.inX !== null && x.inX > 0.9 * x.w) : x.outOp < 0.95 || slid(x.outX, x)));
  const newVisible = pageChange ? (s.find((x) => !x.pre && shown(x))?.t ?? null) : null;
  const newSettled = pageChange ? (s.find((x) => !x.pre && x.key === fin.key && x.state === "active")?.t ?? null) : null;
  // a layer that stays on screen must never jump in scroll position; only an exact restore of its own mark is exempt
  const jumps = scrollJumps(s);
  const ind = {};
  for (const key of ["navRule", "wallRule", "segThumb", "bottomRule"]) {
    const xs = s.map((x) => x.ind?.[key]?.x).filter((v) => v !== undefined);
    if (!xs.length) continue;
    const end = fin.ind?.[key];
    const moves = xs.filter((v, i) => i > 0 && v !== xs[i - 1]).length;
    const firstMove = s.find((x, i) => i > 0 && x.ind?.[key]?.x !== s[i - 1].ind?.[key]?.x)?.t ?? null;
    const lastMove = [...s].reverse().find((x, i, arr) => i < arr.length - 1 && x.ind?.[key]?.x !== arr[i + 1].ind?.[key]?.x)?.t ?? null;
    ind[key] = { moves, firstMoveMs: firstMove, lastMoveMs: lastMove, end: end ? { dx: end.dx, dw: end.dw, cx: end.cx, opacity: end.op } : null };
  }
  const titleAt = s.find((x, i) => i > 0 && x.title !== s[i - 1].title)?.t ?? null;
  const spans = [];
  let open = null;
  for (const x of s) {
    if (x.skeletons > 0 && open === null) open = x.t;
    if (x.skeletons === 0 && open !== null) {
      spans.push([open, x.t]);
      open = null;
    }
  }
  if (open !== null) spans.push([open, "end"]);
  const anim = fr.filter((f) => f.t >= 0 && (lastChange === null || f.t <= lastChange + 34));
  return {
    from: pre.key,
    to: fin.key,
    firstVisualChangeMs: firstChange,
    lastVisualChangeMs: lastChange,
    newContentVisibleMs: newVisible,
    newLayerActiveMs: newSettled,
    blankFramesMs: blank,
    toolbarTitleChangeMs: titleAt,
    scrollJumps: jumps,
    indicator: ind,
    skeletonSpansMs: spans,
    cls: clsOf(rec.layoutShifts),
    panelDipsMs: panelDips(fr),
    doubleExposures: doubleExposures(s),
    // modal sheets and dialogs fade their own panel over the page they keep: only non-modal sheets (the docked side sheet) count
    pixelGhostsMs: rec.ghostPx && !(rec.kind === "sheet" && s.some((x) => x.sheet?.modal)) ? rec.ghostPx.frames : [],
    commitTap: rec.commitTap ?? null,
    longTasks: (rec.longTasks ?? []).length,
    longTaskMaxMs: Math.max(0, ...(rec.longTasks ?? []).map((l) => l.d)),
    chunkLoads: rec.chunkLoads,
    frameCount: fr.length - 1,
    ghostMax: ghostMax(s),
    maxFrameGapMs: anim.reduce((m, f, i) => (i > 0 ? Math.max(m, f.t - anim[i - 1].t) : m), 0),
  };
}

function verdict(rec, budget) {
  const s = rec.summary;
  const fails = [];
  if (rec.kind === "sheet") {
    const sh = s.sheet ?? {};
    if (!sh.measured) fails.push("no open sheet or dialog found: nothing measured");
    if (s.blankFramesMs.length) fails.push(`${s.blankFramesMs.length} blank frames`);
    if (s.firstVisualChangeMs === null) fails.push("nothing changed");
    else if (s.firstVisualChangeMs > budget.firstPixelsMs) fails.push(`first pixels ${s.firstVisualChangeMs} > ${budget.firstPixelsMs} ms`);
    const settled = Math.max(s.lastVisualChangeMs ?? 0, sh.sheetSettledMs ?? 0);
    if (settled > budget.settledMs) fails.push(`settled ${settled} > ${budget.settledMs} ms`);
    if (s.maxFrameGapMs > budget.maxFrameGapMs) fails.push(`frame gap ${s.maxFrameGapMs} > ${budget.maxFrameGapMs} ms`);
    if (sh.scrimFullFirst === false) fails.push("scrim not over the whole panel in the first frame");
    if (s.cls > budget.cls) fails.push(`CLS ${s.cls} > ${budget.cls}`);
    jank(s, budget, fails);
    return { pass: fails.length === 0, budget, fails };
  }
  if (s.blankFramesMs.length) fails.push(`${s.blankFramesMs.length} blank frames`);
  if (s.lastVisualChangeMs !== null && s.lastVisualChangeMs > budget.settledMs) fails.push(`settled ${s.lastVisualChangeMs} > ${budget.settledMs} ms`);
  const firstBudget = s.chunkLoads.length ? budget.firstContentColdMs : budget.firstContentWarmMs;
  if (s.newContentVisibleMs !== null && s.newContentVisibleMs > firstBudget) fails.push(`first content ${s.newContentVisibleMs} > ${firstBudget} ms`);
  if (s.from !== s.to && s.newContentVisibleMs === null) fails.push("new page never shown");
  // the page left in the click: a tap in the commit frame lands on the shield, never on it
  if (s.from !== s.to && s.commitTap && s.commitTap.left !== "active" && s.commitTap.hit === s.commitTap.old)
    fails.push(`a tap in the commit frame (${s.commitTap.t} ms) reached the old page ${s.commitTap.old}`);
  if (s.scrollJumps.length) fails.push(`${s.scrollJumps.length} scroll jumps`);
  if (s.maxFrameGapMs > budget.maxFrameGapMs) fails.push(`frame gap ${s.maxFrameGapMs} > ${budget.maxFrameGapMs} ms`);
  if (s.cls > budget.cls) fails.push(`CLS ${s.cls} > ${budget.cls}`);
  jank(s, budget, fails);
  // the first changed pixels on screen, not only the layer state the sampler reads (a long task delays the paint)
  if (s.from !== s.to && s.firstVisualChangeMs !== null && s.firstVisualChangeMs > firstBudget) fails.push(`first pixels ${s.firstVisualChangeMs} > ${firstBudget} ms`);
  for (const [k, v] of Object.entries(s.indicator)) {
    const e = v.end;
    if (!e || e.opacity < 0.99) continue; // settings has no current item: the rule fades out
    const off = k === "bottomRule" ? Math.abs(e.cx ?? 0) : Math.max(Math.abs(e.dx ?? 0), k === "navRule" || k === "wallRule" || k === "segThumb" ? Math.abs(e.dw ?? 0) : 0);
    if (off > 1) fails.push(`${k} ends ${off} px off its item`);
  }
  return { pass: fails.length === 0, budget, fails };
}

/** What looks jerky: whole panel dips, two pages or titles at once, an old page coming back. */
function jank(s, budget, fails) {
  if (s.panelDipsMs.length) fails.push(`${s.panelDipsMs.length} panel dips (${s.panelDipsMs.join(", ")} ms)`);
  if (s.ghostMax > budget.ghost) fails.push(`ghost ${s.ghostMax} > ${budget.ghost}`);
  if (s.pixelGhostsMs.length) fails.push(`ghost on screen: page before and after drawn together at ${s.pixelGhostsMs.join(", ")} ms`);
  if (s.doubleExposures.length) fails.push(`double exposure ${s.doubleExposures[0].what} at ${s.doubleExposures[0].t} ms (${s.doubleExposures.length} samples)`);
}
