#!/usr/bin/env node
/**
 * Lab: the panel inside Home Assistant's frame (harness ?ha=1: app bar plus panel area, also with
 * ?unbounded=1 where the area gives the panel no height). For every route, desktop and narrow, dock
 * collapsed and expanded, it scrolls the active outlet layer to its end and asserts:
 *   - the panel ends at the bottom of the window (nothing below it is cut off),
 *   - the last element of the page is fully visible above the dock and the bottom navigation,
 *   - the space below the last element is the same on every scrolling route of one setup (spread <= 12 px),
 *   - narrow: the bottom navigation stays pinned to the bottom edge,
 *   - dock expanded: the dock's popover (wide) or sheet (narrow) shows its last ticket in full,
 *     inside the panel.
 * Writes a viewport PNG per case and results.json to --out; exits 1 on any failure.
 *
 *   npm run build:lab && node lab/bounded-scroll.mjs --port 5332 --out <dir> [--routes wall,settings]
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { bundle, shoot, startServer } from "./lab-common.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5332);
const out = resolve(args.out ?? ".lab-out/bounded");
const routes = (args.routes ?? "wall,frames,frames/AA0000000001,library,schedules,activity,settings").split(",");
const FRAMES = [
  { name: "ha", query: { ha: "1" } },
  { name: "ha-unbounded", query: { ha: "1", unbounded: "1" } },
];
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "narrow", width: 390, height: 844 },
];
const DOCK = ["collapsed", "expanded"];
// The shell gives every page the same end padding; what a person sees below the last thing still
// varies by the last component's own inner space (a tile's label padding, a 44 px touch target
// around a text link), which stays under this tolerance. A view adding its own bottom padding does not.
const SPREAD_PX = 12;
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

/** Runs in the page: scroll the active layer to its end and measure what the user sees at the bottom. */
const MEASURE = () => {
  const panel = document.querySelector("artframe-studio-panel");
  const sr = panel.shadowRoot;
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  const deep = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) deep(el.shadowRoot, acc);
    }
    return acc;
  };
  const shown = (el) => {
    for (let n = el; n && n !== sr; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) return false;
    }
    return true;
  };
  const box = (r) => r && { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
  const layer = sr.querySelector("af-router-outlet")?.shadowRoot?.querySelector('section.layer[data-state="active"]');
  if (!layer) return { error: "no active layer" };
  layer.scrollTop = layer.scrollHeight;
  const lr = layer.getBoundingClientRect();
  // The visible part of a rect: scroll containers inside the layer (the wall tray strip) clip it.
  const clipped = (el, r) => {
    let b = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let n = up(el); n && n !== layer; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
      const c = n.getBoundingClientRect();
      b = { left: Math.max(b.left, c.left), top: Math.max(b.top, c.top), right: Math.min(b.right, c.right), bottom: Math.min(b.bottom, c.bottom) };
    }
    return b.right > b.left && b.bottom > b.top ? b : null;
  };
  // the last element: the lowest painted thing with its own content (text, image, control, svg) or
  // its own surface (background, border, shadow), ignoring page wrappers and screen-reader-only boxes
  const own = (el) =>
    ["img", "svg", "canvas", "button", "input", "select", "textarea", "af-image", "af-icon"].includes(el.localName) || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const surface = (cs) => (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") || parseFloat(cs.borderBottomWidth) > 0 || cs.boxShadow !== "none";
  const wrapperH = layer.scrollHeight * 0.9;
  // a column that travels with the page (the frame's stage) is as high as the window and never the end of the page
  const travels = (el) => {
    for (let n = el; n && n !== layer; n = n.assignedSlot ?? n.parentNode ?? n.host) {
      if (n.nodeType === 1 && getComputedStyle(n).position === "sticky" && n.getBoundingClientRect().height > lr.height * 0.8) return true;
    }
    return false;
  };
  let last = null;
  for (const el of deep(layer)) {
    if (el.closest?.("svg") && el.localName !== "svg") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.height >= wrapperH) continue;
    const cs = getComputedStyle(el);
    if (cs.position === "fixed" || (cs.clipPath && cs.clipPath !== "none")) continue;
    if (!own(el) && !surface(cs)) continue;
    if (!shown(el)) continue;
    // what a scroller inside the page (the library column beside the frames) keeps out of sight ends with that scroller
    const part = clipped(el, r);
    if (part && (!last || part.bottom > last.r.bottom) && !travels(el)) last = { el, r: part };
  }
  // words inside a row or a button end with it, across its shadow root: its own padding belongs to it
  let row = null;
  for (let n = last?.el; n && n !== layer; n = n.assignedSlot ?? n.parentNode ?? n.host) {
    if (n.nodeType === 1 && n.matches("li, [role=listitem], .row, button") && n.getBoundingClientRect().height < 120) row = n;
  }
  if (row) last = { el: last.el, r: row.getBoundingClientRect() };
  // what covers the bottom of the layer: the dock (collapsed bar or summary) and the bottom navigation
  const dock = sr.querySelector("af-dock");
  const narrow = dock?.hasAttribute("narrow");
  const dockBar = dock?.shadowRoot?.querySelector(narrow ? ".bar" : ".summary");
  const nav = sr.querySelector("af-bottom-nav");
  const covers = [];
  if (dockBar && shown(dockBar)) covers.push({ what: "dock", r: dockBar.getBoundingClientRect() });
  if (nav && !nav.hidden && shown(nav)) covers.push({ what: "bottom-nav", r: nav.getBoundingClientRect() });
  // Fully visible: the last element, and every piece of content near the bottom (text, image,
  // control), stays inside the layer and out from under the dock and the bottom navigation. A floating
  // card over an empty part of a bleed screen's bar is fine; over its content it is not.
  const hit = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5;
  const hiddenBy = [];
  if (last && last.r.bottom > lr.bottom + 0.5) hiddenBy.push(`last element ends ${Math.round(last.r.bottom - lr.bottom)} px below the layer`);
  for (const el of deep(layer)) {
    if (!own(el) || (el.closest?.("svg") && el.localName !== "svg")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < lr.bottom - 200) continue;
    const cs = getComputedStyle(el);
    if (cs.clipPath && cs.clipPath !== "none") continue;
    const seen = clipped(el, r);
    if (!seen || !shown(el)) continue;
    for (const c of covers)
      if (hit(seen, c.r)) hiddenBy.push(`${el.localName}.${typeof el.className === "string" ? el.className : ""} "${(el.textContent ?? "").trim().slice(0, 24)}" under the ${c.what}`);
  }
  // the spacing below the last element, measured to the first thing that ends the page: the dock
  // (the layer reserves its height over the full width) or the layer's bottom edge
  // a page that runs under the dock (ownsDock) gets the strip the dock takes as the layer's own padding
  const end = Math.min(lr.bottom - (parseFloat(getComputedStyle(layer).paddingBottom) || 0), ...covers.map((c) => c.r.top));
  const panelR = panel.getBoundingClientRect();
  const navR = nav && !nav.hidden ? nav.getBoundingClientRect() : null;
  return {
    scrollTop: Math.round(layer.scrollTop),
    scrollHeight: layer.scrollHeight,
    clientHeight: layer.clientHeight,
    atEnd: layer.scrollTop + layer.clientHeight >= layer.scrollHeight - 1,
    layer: box(lr),
    panel: box(panelR),
    window: innerHeight,
    last: last ? { tag: last.el.localName, cls: typeof last.el.className === "string" ? last.el.className : "", text: (last.el.textContent ?? "").trim().slice(0, 40), ...box(last.r) } : null,
    covers: covers.map((c) => ({ what: c.what, ...box(c.r) })),
    overflows: layer.scrollHeight > layer.clientHeight + 1,
    hiddenBy,
    end: Math.round(end),
    gap: last ? Math.round(end - last.r.bottom) : null,
    bottomNav: navR ? { ...box(navR), pinned: Math.abs(navR.bottom - Math.min(innerHeight, panelR.bottom)) <= 1 } : null,
  };
};

/** Runs in the page: the expanded dock's list, scrolled to its end; is the last ticket fully inside the panel? */
const DOCK_LIST = () => {
  const panel = document.querySelector("artframe-studio-panel");
  const dock = panel.shadowRoot.querySelector("af-dock");
  const narrow = dock.hasAttribute("narrow");
  const pr = panel.getBoundingClientRect();
  if (!narrow) {
    const pop = dock.shadowRoot.querySelector(".pop");
    if (!pop || pop.hidden) return { error: "dock popover not open" };
    pop.scrollTop = pop.scrollHeight;
    const r = pop.getBoundingClientRect();
    const tickets = [...pop.querySelectorAll("af-ticket")];
    const lt = tickets.at(-1)?.getBoundingClientRect();
    return {
      kind: "popover",
      tickets: tickets.length,
      container: { top: Math.round(r.top), bottom: Math.round(r.bottom) },
      lastTicket: lt && { top: Math.round(lt.top), bottom: Math.round(lt.bottom) },
      ok: !!lt && r.top >= pr.top - 0.5 && lt.top >= r.top - 0.5 && lt.bottom <= r.bottom + 0.5 && lt.bottom <= pr.bottom + 0.5,
    };
  }
  const sheet = dock.shadowRoot.querySelector("af-sheet");
  if (!sheet?.hasAttribute("open")) return { error: "dock sheet not open" };
  // the sheet scrolls in its own body: scroll every scrollable box of it to the end
  const all = [sheet, ...(sheet.shadowRoot ? sheet.shadowRoot.querySelectorAll("*") : [])];
  for (const el of all) if (el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== "visible") el.scrollTop = el.scrollHeight;
  const tickets = [...sheet.querySelectorAll("af-ticket")];
  const lt = tickets.at(-1)?.getBoundingClientRect();
  const panelBottom = Math.min(innerHeight, pr.bottom);
  return {
    kind: "sheet",
    tickets: tickets.length,
    lastTicket: lt && { top: Math.round(lt.top), bottom: Math.round(lt.bottom) },
    ok: !!lt && lt.top >= pr.top - 0.5 && lt.bottom <= panelBottom + 0.5,
  };
};

const server = await startServer(port);
const results = { generatedAt: new Date().toISOString(), spreadLimitPx: SPREAD_PX, cases: [], groups: [], failures: [] };
let browser;
try {
  browser = await chromium.launch();
  for (const frame of FRAMES) {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, reducedMotion: "reduce", locale: "de-DE", hasTouch: vp.name === "narrow" });
      for (const dock of DOCK) {
        const group = { frame: frame.name, viewport: vp.name, dock, gaps: {} };
        for (const route of routes) {
          const name = `${frame.name}-${vp.name}-dock-${dock}-${route.replace(/\//g, "_")}`;
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (e) => errors.push(String(e)));
          page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
          const rec = { name, frame: frame.name, viewport: vp.name, dock, route, fails: [] };
          try {
            const q = new URLSearchParams({ mock: "1", dark: "0", lang: "de", path: `/${route}`, ...frame.query });
            await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForFunction(
              () => {
                const o = document.querySelector("artframe-studio-panel")?.shadowRoot?.querySelector("af-router-outlet");
                return !!o?.shadowRoot?.querySelector('section.layer[data-state="active"] .column > :not(af-skeleton-gate)');
              },
              null,
              { timeout: 8000 },
            );
            await page.waitForTimeout(900);
            if (dock === "expanded") {
              const opened = await page.evaluate(() => {
                const d = document.querySelector("artframe-studio-panel").shadowRoot.querySelector("af-dock");
                const b = d?.shadowRoot?.querySelector(d.hasAttribute("narrow") ? ".bar" : ".summary");
                if (!b) return false;
                if (b.getAttribute("aria-expanded") !== "true") b.click();
                return true;
              });
              if (!opened) throw new Error("no dock to expand");
              await page.waitForTimeout(500);
            }
            rec.page = await page.evaluate(MEASURE);
            await page.waitForTimeout(150);
            rec.page = await page.evaluate(MEASURE); // after lazy content below the fold rendered
            if (rec.page.error) throw new Error(rec.page.error);
            const m = rec.page;
            if (Math.abs(m.panel.bottom - m.window) > 1) rec.fails.push(`panel ends at ${m.panel.bottom}, window at ${m.window}`);
            if (!m.atEnd) rec.fails.push("layer did not scroll to its end");
            if (!m.last) rec.fails.push("no last element found");
            if (m.hiddenBy.length) rec.fails.push(`not fully visible: ${m.hiddenBy.slice(0, 4).join("; ")}`);
            if (vp.name === "narrow" && dock === "collapsed" && !m.bottomNav?.pinned) rec.fails.push(`bottom navigation not pinned: ${JSON.stringify(m.bottomNav)}`);
            if (dock === "expanded") {
              rec.dockList = await page.evaluate(DOCK_LIST);
              if (rec.dockList.error) rec.fails.push(rec.dockList.error);
              else if (!rec.dockList.ok) rec.fails.push(`dock ${rec.dockList.kind}: last ticket not fully visible ${JSON.stringify(rec.dockList)}`);
            }
            // equal spacing applies to pages that scroll (a short page ends where its content ends);
            // the narrow dock sheet locks the page, so that setup is not compared
            if (m.last && m.overflows && !(vp.name === "narrow" && dock === "expanded")) group.gaps[route] = m.gap;
            await shoot(page, join(out, `${name}.png`));
          } catch (err) {
            rec.fails.push(String(err?.message ?? err));
          }
          if (errors.length) rec.fails.push(`console: ${errors.slice(0, 3).join(" | ")}`);
          results.cases.push(rec);
          for (const f of rec.fails) results.failures.push(`${name}: ${f}`);
          console.log(rec.fails.length ? "FAIL" : "ok  ", name, rec.page?.gap ?? "", rec.fails.join("; "));
          await page.close();
        }
        const gaps = Object.values(group.gaps);
        group.spread = gaps.length ? Math.max(...gaps) - Math.min(...gaps) : 0;
        if (group.spread > SPREAD_PX) results.failures.push(`${frame.name}-${vp.name}-dock-${dock}: bottom spacing differs by ${group.spread} px ${JSON.stringify(group.gaps)}`);
        results.groups.push(group);
      }
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
console.log(`${results.cases.length} cases, ${results.failures.length} failures`);
for (const f of results.failures) console.log(" -", f);
process.exit(results.failures.length ? 1 : 0);
