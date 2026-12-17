#!/usr/bin/env node
/**
 * Lab: serves the built bundle with the mock transport, screenshots every route at desktop and
 * mobile in light and dark, and asserts the basics (console errors, failed requests, horizontal
 * overflow, text overlap, images loaded). Writes PNGs and results.json to --out.
 *
 *   npm run build:lab && npm run lab -- --port 5180 --out <dir> [--routes wall,frames] [--fixture phases]
 *     [--widths 768,1024,1920] [--themes light] [--theme dark] [--lang de,en] [--clock 12|24] [--numbers <number_format>] [--week <first_weekday>]
 *
 * --state-file <key> runs lab/states/<key>.mjs instead of the route list.
 * --lang runs every entry in each language (default de); a states entry that names its own `lang`
 * keeps it and runs once. --theme is --themes for one theme. An entry whose `act` throws is an act
 * error: it counts in results.json and fails the run, so a state that never opened is never green.
 * Every shot also runs the alignment and rhythm gates (lab/gates/alignment.mjs, rhythm.mjs) and, after the picture is taken, the hover, fields and
 * tooltips gates (lab/gates/hover.mjs, fields.mjs, tooltips.mjs); their findings count like any other problem.
 * Every shot gets its picture regions next to it (<name>.regions.json) for look-gate --shots.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, inspect, shoot, startServer, stateFileEntries } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";
import { withoutExpected } from "./expected-failures.mjs";
import { failures, inPage as alignment } from "./gates/alignment.mjs";
import { failures as rhythmFailures, inPage as rhythm } from "./gates/rhythm.mjs";
import { hoverFailures } from "./gates/hover.mjs";
import { fieldFailures } from "./gates/fields.mjs";
import { tipFailures } from "./gates/tooltips.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5180);
const out = resolve(args.out ?? join(here, "../.lab-out"));
const routes = (args.routes ?? "wall,frames,library,schedules,activity,settings,kit").split(",");
const fixtures = (args.fixture ?? "default").split(",");
// --viewports 390x844,768x1024 replaces the default desktop and mobile; --widths adds light-theme checks.
const VIEWPORTS = [
  ...(args.viewports
    ? args.viewports.split(",").map((v) => {
        const [width, height] = v.split("x").map(Number);
        return { name: `w${width}`, width, height };
      })
    : [
        { name: "desktop", width: 1440, height: 900 },
        { name: "mobile", width: 390, height: 844 },
      ]),
  // --widths 768,1024,1920 adds light-theme checks at more widths (named w<width>)
  ...(args.widths ?? "")
    .split(",")
    .filter(Boolean)
    .map((w) => ({ name: `w${w}`, width: Number(w), height: Number(w) < 600 ? 844 : 900, extra: true })),
];
const steps = (args.steps ?? "").split(",").filter(Boolean);
const STEP_SELECTORS = { edit: 'af-icon-button[icon="edit"]', select: ".slot .hit", menu: ".slot.selected .chips af-icon-button[icon=more]" };
const THEMES = (args.theme ?? args.themes ?? "light,dark").split(",");
const LANGS = (args.lang ?? "de").split(",");
for (const l of LANGS) if (!["de", "en"].includes(l)) throw new Error(`--lang ${l}: de or en`);
for (const t of THEMES) if (!["light", "dark"].includes(t)) throw new Error(`--theme ${t}: light or dark`);
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

const server = await startServer(port);

// --states <name> loads lab/states-<name>.mjs: a list of { name, fixture, route, lang?, act? } where `act`
// drives the page (open a dialog, expand a row) before the shot. Without it every route runs on every fixture.
const entries = args["state-file"]
  ? await stateFileEntries(args["state-file"])
  : args.states
    ? (await import(`./states-${args.states}.mjs`)).default
    : fixtures.flatMap((fixture) => routes.map((route) => ({ name: `${fixture}-${route}`, fixture, route })));

const results = {
  generatedAt: new Date().toISOString(),
  shots: [],
  totals: { actErrors: 0, consoleErrors: 0, failedRequests: 0, overflow: 0, overlap: 0, images: 0, alignment: 0, rhythm: 0, hover: 0, fields: 0, tooltips: 0 },
};
// The browser and the server are released even when a shot throws.
let browser;
try {
  browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    // the --widths checks run in light, or in the one theme asked for
    for (const theme of vp.extra ? [THEMES.includes("light") ? "light" : THEMES[0]] : THEMES) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE" });
      for (const [entry, lang] of entries.flatMap((e) => (e.lang ? [[e, e.lang]] : LANGS.map((l) => [e, l])))) {
        const { name, fixture, route, act } = entry;
        const page = await context.newPage();
        const consoleErrors = [];
        const failedRequests = [];
        page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
        page.on("pageerror", (e) => consoleErrors.push(String(e)));
        page.on("requestfailed", (r) => failedRequests.push(`${r.url()} ${r.failure()?.errorText ?? ""}`));
        page.on("response", (r) => r.status() >= 400 && failedRequests.push(`${r.status()} ${r.url()}`));
        await page.goto(stateUrl(port, { fixture, route, dark: theme === "dark", lang, clock: args.clock, numbers: args.numbers, week: args.week }), { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        await page
          .waitForFunction(
            () => {
              const p = document.querySelector("artframe-studio-panel");
              const o = p?.shadowRoot?.querySelector("af-router-outlet");
              return !!o?.shadowRoot?.querySelector('section.layer[data-state="active"] .column > :not(af-skeleton-gate)');
            },
            null,
            { timeout: 8000 },
          )
          .catch(() => {});
        await page.waitForTimeout(600);
        for (const step of steps) {
          await page.evaluate((selector) => {
            const find = (root) => {
              const hit = root.querySelector(selector);
              if (hit) return hit;
              for (const el of root.querySelectorAll("*")) {
                const inner = el.shadowRoot && find(el.shadowRoot);
                if (inner) return inner;
              }
              return null;
            };
            find(document.querySelector("artframe-studio-panel").shadowRoot)?.click();
          }, STEP_SELECTORS[step]);
          await page.waitForTimeout(900);
        }
        const actErrors = [];
        if (act) {
          try {
            await act(page, vp);
          } catch (e) {
            actErrors.push(String(e).split("\n")[0].slice(0, 200));
          }
          await page.waitForTimeout(500);
        }
        // Show the whole page: grow the viewport to the content height, then inspect and shoot.
        const { height } = await page.evaluate(inspect);
        await page.setViewportSize({ width: vp.width, height: Math.min(Math.max(height, vp.height), 6000) });
        await page.waitForTimeout(300);
        const { problems } = await page.evaluate(inspect);
        problems.alignment = failures(await page.evaluate(`(${alignment})()`));
        problems.rhythm = rhythmFailures(await page.evaluate(`(${rhythm})()`));
        const file = `${name}${steps.length ? "-" + steps.join("+") : ""}-${vp.name}-${theme}-${lang}.png`;
        await shoot(page, join(out, file));
        // these three move the mouse and focus, so they run after the picture
        problems.hover = await hoverFailures(page);
        problems.fields = await fieldFailures(page);
        problems.tooltips = await tipFailures(page);
        const loaded = withoutExpected(failedRequests, consoleErrors, entry.expectFailed);
        results.shots.push({ file, route, fixture, viewport: vp.name, theme, lang, actErrors, consoleErrors: loaded.consoleErrors, failedRequests: loaded.failedRequests, ...problems });
        if (actErrors.length) console.log(`FAIL ${file}: act ${actErrors.join("; ")}`);
        results.totals.actErrors += actErrors.length;
        results.totals.consoleErrors += loaded.consoleErrors.length;
        results.totals.failedRequests += loaded.failedRequests.length;
        results.totals.overflow += problems.overflow.length;
        results.totals.overlap += problems.overlap.length;
        results.totals.images += problems.images.length;
        results.totals.alignment += problems.alignment.length;
        results.totals.rhythm += problems.rhythm.length;
        for (const k of ["hover", "fields", "tooltips"]) results.totals[k] += problems[k].length;
        await page.close();
      }
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.totals));
console.log(`${results.shots.length} screenshots and results.json in ${out}`);
process.exit(Object.values(results.totals).some((n) => n > 0) ? 1 : 0);
