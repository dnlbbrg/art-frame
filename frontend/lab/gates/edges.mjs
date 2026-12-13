#!/usr/bin/env node
/**
 * Gate "edges". Every view shares one left and one right edge with the app bar: left is the left edge of the brand
 * mark (narrow: of the first thing in the bar), right is the right edge of the last header icon's glyph (settings).
 * In a rendered page it measures the visible ink of the active page (text, pictures, icons, borders and fills, the
 * parts no scroller hides; a fill that runs to the panel edge is a bleed and not ink) and fails when
 *
 *   a. the leftmost content ink is not on the left edge or the rightmost is not on the right edge (1 px); a hairline
 *      from edge to edge (a stepper's rule) is no content and does not stand in for it;
 *   b. any ink lies outside the two edges, or a row starts or ends a few px (at most NEAR) inside an edge;
 *   c. a row of the page's top-level blocks neither starts on the left edge nor ends on the right edge (a narrow
 *      centred column), measured by the ink of each block (its words and glyphs, not the padding of its hit box),
 *      unless it is a frame's preview drawn to scale, centred between the edges (listed under `accepted` in
 *      results.json with its numbers); a photo, the wall photo too, runs from edge to edge; and a row of repeated
 *      items (cards, tiles) from the left edge that stops far before the right one without ending in running words
 *      (a fixed width grid leaving the free width empty), unless it is the short last row of a grid or a scrolling strip;
 *   d. the image studio's stage ground does not run from panel side to panel side;
 *   e. in an open sheet or dialog, the content does not keep one inset on both sides of the panel, or a part (header,
 *      body, footer) stands on neither content edge.
 *
 * The measuring runs in the browser (lab/edges-ink.mjs, lab/edges-rows.mjs), the judging is lab/edges-check.mjs: every
 * file in lab/gates is a gate of its own. Without a page it judges the source (checkSource): the app bar and the page column pad with --af-edge, and no
 * view narrows the content with a max-width of its own (--af-content-max is gone).
 *
 *   LAB_BUNDLE=<lab build> node lab/gates/edges.mjs [--port 5231] [--out <dir>]
 *
 * runs every view (plus one dialog and the onboarding) at 390x844, 768x1024, 1440x900 and 2560x1440 and writes
 * <out>/results.json and one PNG per view and viewport.
 */
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { acceptedOf, checkMeasured, checkSheet, checkSource } from "../edges-check.mjs";
import { inPage } from "../edges-rows.mjs";

// the measuring and the judging live beside the lab scripts (lab/edges-*.mjs): every file in lab/gates is a gate
export { acceptedOf, checkMeasured, checkSheet, checkSource, inPage };

const here = fileURLToPath(new URL(".", import.meta.url));

export const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
  { width: 2560, height: 1440 },
];

const PANEL_FIND = `
  const walk = (root, sel) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.matches(sel)) return el;
      const hit = el.shadowRoot && walk(el.shadowRoot, sel);
      if (hit) return hit;
    }
    return null;
  };
  const find = (sel) => walk(document.querySelector("artframe-studio-panel").shadowRoot, sel);`;

const openAlbumDialog = async (page) => {
  await page.evaluate(`(() => {${PANEL_FIND}
    const v = find("af-view-library");
    const rail = v.shadowRoot.querySelector("lib-rail");
    if (rail) rail.shadowRoot.querySelector("af-list-item.add").dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    else v.shadowRoot.querySelector("af-menu.scope").dispatchEvent(new CustomEvent("af-select", { detail: { id: "new-album" } }));
  })()`);
  await page.waitForTimeout(900);
};

const onboardingAt = (step) => async (page) => {
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), ["artframe_studio.onboarding", JSON.stringify({ step, done: [], later: false, finished: false })]);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
};

/** The views the gate loads: every section, the frame detail, the image studio, one dialog and the onboarding. */
export const VIEWS = [
  { name: "wall", fixture: "default", route: "wall" },
  { name: "frames", fixture: "default", route: "frames" },
  { name: "library", fixture: "default", route: "library" },
  { name: "schedules", fixture: "default", route: "schedules" },
  { name: "activity", fixture: "default", route: "activity" },
  { name: "settings", fixture: "default", route: "settings" },
  { name: "frame-detail", fixture: "default", route: "frames/AA0000000001" },
  { name: "studio", fixture: "default", route: "library/image/img-0001/studio" },
  { name: "dialog", fixture: "default", route: "library", act: openAlbumDialog },
  { name: "onboarding", fixture: "firstrun", route: "onboarding", act: onboardingAt("frames") },
];

/**
 * Runs in the page: the app bar's edges, the ink of the active page and the insets of an open sheet or dialog.
 * Self-contained, because it is passed to the browser as source.
 */
export default {
  name: "edges",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    const m = await page.evaluate(`(${inPage})()`);
    fails.push(...checkMeasured(m));
    return fails;
  },
};

// ---------- command line: every view at every viewport, with screenshots and results.json ----------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { mkdirSync, writeFileSync, existsSync } = await import("node:fs");
  const { chromium } = await import("playwright");
  const { bundle, startServer } = await import("../lab-common.mjs");
  const { stateUrl } = await import("../state-url.mjs");
  const { SHEETS } = await import("../sheet-cases.mjs");
  const arg = (name, fallback) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > 0 ? process.argv[at + 1] : fallback;
  };
  const port = Number(arg("port", 5231));
  const out = resolve(arg("out", join(here, "../../.lab-out/edges")));
  const only = arg("views", "").split(",").filter(Boolean);
  if (!existsSync(join(bundle, "artframe-studio.js"))) {
    console.error("No bundle found. Run `npm run build:lab` first or set LAB_BUNDLE.");
    process.exit(1);
  }
  mkdirSync(out, { recursive: true });
  const results = { generatedAt: new Date().toISOString(), tolerancePx: 1, runs: [], failures: 0 };
  const server = await startServer(port);
  let browser;
  try {
    browser = await chromium.launch();
    for (const vp of VIEWPORTS) {
      // every sheet and dialog of lab/dialogs.mjs as well, opened the way a person opens it (its touch cases open the
      // same sheets as their mouse cases and are left to dialogs.mjs)
      const sheets = SHEETS.filter((c) => !c.touch && !(c.narrow && vp.width >= 600) && !(c.wide && vp.width < 600)).map((c) => ({
        name: `sheet-${c.name}`,
        fixture: c.fixture ?? "default",
        route: c.route,
        // the address lab/dialogs.mjs opens: inside Home Assistant's frame unless the case says otherwise
        query: { ...(c.noFrame ? {} : { ha: "1" }), ...(c.query ?? {}) },
        sheet: true,
        act: (page) => c.open(page, "de"),
      }));
      for (const view of [...VIEWS, ...sheets].filter((v) => !only.length || only.includes(v.name))) {
        const page = await browser.newPage({ viewport: vp, reducedMotion: "reduce", locale: "de-DE" });
        try {
          // a sheet case opens the address lab/dialogs.mjs opens (no kit), a view the lab's state address
          const url = view.sheet
            ? `http://127.0.0.1:${port}/?${new URLSearchParams({ mock: "1", fixture: view.fixture, dark: "0", path: `/${view.route}`, lang: "de", ...view.query })}`
            : stateUrl(port, { fixture: view.fixture, route: view.route });
          await page.goto(url, { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(1200);
          // a sheet opens from the page: wait for it the way lab/dialogs.mjs does
          if (view.sheet)
            await page
              .waitForFunction(
                () => {
                  const o = document.querySelector("artframe-studio-panel")?.shadowRoot?.querySelector("af-router-outlet");
                  return !!o?.shadowRoot?.querySelector('section.layer[data-state="active"] .column > :not(af-skeleton-gate)');
                },
                null,
                { timeout: 8000 },
              )
              .catch(() => {});
          const opened = view.act ? await view.act(page) : true;
          if (view.sheet) await page.waitForTimeout(900);
          // the pointer rests off the content: a box under it would read as a hover fill
          await page.mouse.move(vp.width - 1, 0);
          const m = await page.evaluate(`(${inPage})()`);
          // with a sheet open the page behind it may make room for it (a docked sheet): the run judges the sheet
          const fails = !m ? ["nothing to measure (no app bar)"] : view.sheet ? checkSheet(m) : checkMeasured(m);
          if (view.sheet && opened === false) fails.push("opener not found");
          else if (view.sheet && !m?.sheet) fails.push("no sheet or dialog open");
          const shot = join(out, `${view.name}-${vp.width}x${vp.height}.png`);
          await page.screenshot({ path: shot });
          results.runs.push({ view: view.name, viewport: `${vp.width}x${vp.height}`, pass: fails.length === 0, measured: m, fails, accepted: acceptedOf(m), screenshot: shot });
          results.failures += fails.length;
          console.log(`${fails.length ? "FAIL" : "ok  "} ${view.name} ${vp.width}x${vp.height}${fails.length ? "\n  " + fails.join("\n  ") : ""}`);
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    await browser?.close();
    server.close();
  }
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  console.log(`edges: ${results.runs.length} runs, ${results.runs.filter((r) => !r.pass).length} failing, ${results.failures} failures; ${join(out, "results.json")}`);
  process.exit(results.failures ? 1 : 0);
}
