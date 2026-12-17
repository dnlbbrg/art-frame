#!/usr/bin/env node
/**
 * Lab: where the library puts things, measured in a real browser. Opens the lab states of the library (the state files
 * under lab/states) in German, light and dark, on a desktop (1280) and a phone (390), and asserts boxes and pixels:
 * the drop frame is unbroken at the toolbar and stands clear of the tiles, the lines above the grid and the dialog rows
 * stand on the content edge, a count is never a false zero, the phone's selection bar spans the screen, a tile's
 * day count is not cut, a notice keeps its action under the sentence, a sized dialog keeps its guide mark, the page does
 * not move by a pixel between "Alle Bilder", a source and an album. Writes results.json, and with --shots one
 * screenshot per case, to --out; exits 1 on any failure.
 *
 *   LAB_BUNDLE=<lab build> node lab/library-geometry.mjs [--port 5252] [--out .lab-out/library-geometry] [--only drop-library,picker,...] [--shots]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer, stateFileEntries } from "./lab-common.mjs";
import { decodePng } from "./png-decode.mjs";
import { stateUrl } from "./state-url.mjs";
import { CASES } from "./library-geometry-cases.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5252);
const out = resolve(args.out ?? ".lab-out/library-geometry");
const only = args.only ? new Set(args.only.split(",")) : null;
const shots = flags.includes("--shots");
mkdirSync(out, { recursive: true });

/** What counts as the same edge or line: a layout rounds to a pixel. */
const TOL = 1;

/** The kit a case gets: waiting checks, boxes, and a pixel read from a real screenshot. */
function kit(page, record, name, theme) {
  const self = {
    page,
    TOL,
    async check(what, read, wanted) {
      const is = (v) => (typeof wanted === "function" ? wanted(v) : JSON.stringify(v) === JSON.stringify(wanted));
      let got;
      for (const end = Date.now() + 6_000; Date.now() < end; await page.waitForTimeout(100)) {
        got = await Promise.resolve(read()).catch((e) => `error: ${String(e.message).split("\n")[0]}`);
        if (is(got)) break;
      }
      record({ what: `${name}: ${what}`, ok: !!is(got), got, ...(typeof wanted === "function" ? {} : { wanted }) });
    },
    /** The box of the first match of a (shadow piercing) selector, or null. */
    box: (selector) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
        })
        .catch(() => null),
    /** The left edge of the first line of text under `selector`, which a box with padding hides. */
    inkLeft: (selector) =>
      page
        .locator(selector)
        .first()
        .evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects()[0]?.left ?? null;
        }),
    /** Whether the pixel at (x, y) of the page as the person sees it is ink: dark on the light page, light on the dark one. */
    async inkAt(x, y) {
      const image = decodePng(await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } }));
      const [r, g, b] = image.at(0, 0);
      return theme === "dark" ? r + g + b > 450 : r + g + b < 330;
    },
  };
  return self;
}

/** Opens the named lab state of a state file (its fixture, route and act) on a fresh page. */
async function openState(browser, { file, state, route, fixture, theme, width, height, lang = "de" }, port) {
  const entry = (await stateFileEntries(file)).find((e) => e.name === state);
  if (!entry) throw new Error(`state ${state} not found in ${file}`);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE", hasTouch: width < 600 });
  const page = await context.newPage();
  await page.goto(stateUrl(port, { fixture: fixture ?? entry.fixture, route: route ?? entry.route, dark: theme === "dark", lang }), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
  if (entry.act) await entry.act(page);
  await page.waitForTimeout(600);
  return { context, page };
}

const results = { generatedAt: new Date().toISOString(), checks: [], failures: [] };
const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch();
  for (const c of CASES) {
    if (only && !only.has(c.id)) continue;
    for (const theme of c.themes ?? ["light"]) {
      for (const [width, height] of c.viewports) {
        const name = `${c.id} ${width} ${theme}`;
        const record = (check) => {
          results.checks.push({ case: name, ...check });
          console.log(check.ok ? "ok  " : "FAIL", check.what, check.ok ? "" : JSON.stringify(check.got));
        };
        let opened;
        try {
          opened = await openState(browser, { ...c.state, theme, width, height }, port);
          opened.page.on("pageerror", (e) => record({ what: `${name}: no page error`, ok: false, got: String(e) }));
          const go = async (route) => {
            await opened.page.goto(stateUrl(port, { fixture: c.state.fixture ?? "default", route, dark: theme === "dark", lang: "de" }), { waitUntil: "networkidle" });
            await opened.page.evaluate(() => document.fonts.ready);
            await opened.page.waitForTimeout(1200);
          };
          await c.run(kit(opened.page, record, name, theme), { width, height, theme, go });
          if (shots) await opened.page.screenshot({ path: join(out, `${c.id}-w${width}-${theme}-de.png`), timeout: 60_000 });
        } catch (e) {
          record({ what: `${name}: ran to its end`, ok: false, got: String(e.message).split("\n").slice(0, 3).join(" ") });
        }
        await opened?.context.close();
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
results.failures = results.checks.filter((c) => !c.ok);
writeFileSync(join(out, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
console.log(`${results.checks.length - results.failures.length} of ${results.checks.length} checks passed, results in ${join(out, "results.json")}`);
process.exit(results.failures.length ? 1 : 0);
