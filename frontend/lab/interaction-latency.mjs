#!/usr/bin/env node
/**
 * Lab: how long the panel takes to answer a person, with the CPU throttled four times, against the mock fixture
 * `busyHousehold` (640 pictures, 12 frames). It measures the first render of every route and, for each interaction,
 * the time from the input to the next paint (the Event Timing duration, as INP reads it) and the long tasks (over 50 ms)
 * that ran meanwhile: select and multi-select in the library (one, a second, a Shift range, select all, with the first page
 * and with every page loaded), open and close a frame's page, open the slideshow editor and type into Von and Bis, drag a
 * picture on the wall, switch tabs. Budget: no interaction above 200 ms, no long task above 100 ms after a route's first
 * render. Writes results.json (the committed numbers from before the fixes under `before`, this run under `after`) to --out;
 * exits 1 above the budget.
 *
 *   node lab/interaction-latency.mjs [--port 5220] [--out .lab-out/interaction-latency] [--viewport 1280|390] [--repeat 3] [--skip-build] [--write-before]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";
import { INIT, ROUTE_READY, median, pageOf } from "./interaction-latency-kit.mjs";
import { JOURNEYS } from "./interaction-latency-journeys.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const here = fileURLToPath(new URL(".", import.meta.url));
const port = Number(args.port ?? 5220);
const out = resolve(args.out ?? ".lab-out/interaction-latency");
const viewport = args.viewport === "390" ? { name: "390", width: 390, height: 844, hasTouch: true } : { name: "1280", width: 1280, height: 800, hasTouch: false };
const repeat = Number(args.repeat ?? 3);
const BUDGET = { interactionMs: 200, longTaskMs: 100, throttle: 4 };
const FIXTURE = "busyHousehold";

if (!flags.includes("--skip-build") && !process.env.LAB_BUNDLE) {
  execFileSync("npm", ["run", "build:lab"], { cwd: resolve(here, ".."), stdio: "inherit" });
}
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first (or point LAB_BUNDLE at a lab build).");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

const origin = `http://127.0.0.1:${port}`;
const server = await startServer(port);
let browser;

/** One fresh, throttled page on `route`; waits for the route's content and returns the page with the time it took. */
async function openPage(route) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, hasTouch: viewport.hasTouch, locale: "de-DE", colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.addInitScript(INIT);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: BUDGET.throttle });
  await page.goto(`${origin}/lab/${route}?fixture=${FIXTURE}&lang=de`, { waitUntil: "commit" });
  const firstRender = await page.waitForFunction(ROUTE_READY, route, { polling: "raf", timeout: 60_000 }).then((h) => h.jsonValue());
  await page.waitForTimeout(800);
  return { context, page, firstRender };
}

/** Runs every journey `repeat` times and keeps the median of each number. */
async function run() {
  const rounds = [];
  for (let n = 0; n < repeat; n += 1) {
    const round = { firstRender: {}, interactions: {}, longTasks: [], wrong: [] };
    for (const route of ["wall", "frames", "library", "schedules", "activity"]) {
      const { context, page, firstRender } = await openPage(route);
      round.firstRender[route] = Math.round(firstRender);
      // what ran long after the route was on screen, while nobody did anything
      await page.waitForTimeout(1500);
      round.longTasks.push(...(await pageOf(page).idleLongTasks(route, firstRender)));
      await context.close();
    }
    for (const [name, journey] of Object.entries(JOURNEYS)) {
      if (journey.wideOnly && viewport.width < 600) continue;
      const { context, page, firstRender } = await openPage(journey.route);
      const j = pageOf(page, { origin, fixture: FIXTURE, viewport, readyAt: firstRender, out, journey: name });
      try {
        await journey.run(j);
      } catch (e) {
        console.error(`journey ${name} stopped: ${String(e.message).split("\n")[0]}`);
        await page.screenshot({ path: join(out, `${name}-stuck.png`) }).catch(() => undefined);
        j.record(`${name}: journey stopped`, { ms: Infinity, longTasks: [], error: String(e.message).split("\n")[0] });
      }
      Object.assign(round.interactions, j.results());
      round.wrong.push(...j.wrong());
      round.longTasks.push(...(await j.longTasksAfterFirstRender()));
      await context.close();
    }
    rounds.push(round);
    console.log(`round ${n + 1} of ${repeat} done`);
  }
  return rounds;
}

const summary = (rounds) => {
  const names = Object.keys(rounds[0].interactions);
  return {
    firstRenderMs: Object.fromEntries(Object.keys(rounds[0].firstRender).map((r) => [r, median(rounds.map((x) => x.firstRender[r]))])),
    interactionMs: Object.fromEntries(names.map((k) => [k, median(rounds.map((x) => x.interactions[k]?.ms ?? Infinity))])),
    interactionInpMs: Object.fromEntries(names.map((k) => [k, median(rounds.map((x) => x.interactions[k]?.inp ?? Infinity))])),
    longestLongTaskMs: Math.max(0, ...rounds.map((x) => Math.max(0, ...x.longTasks.map((t) => t.duration)))),
    // the tasks over the budget, one line per place they ran in
    longTasksOver100: [
      ...Map.groupBy(
        rounds.flatMap((x) => x.longTasks.filter((t) => t.duration > BUDGET.longTaskMs)),
        (t) => t.where,
      ),
    ].map(([where, tasks]) => ({
      where,
      count: tasks.length,
      maxMs: Math.round(Math.max(...tasks.map((t) => t.duration))),
    })),
  };
};

try {
  browser = await chromium.launch();
  const rounds = await run();
  const after = summary(rounds);
  const baselineFile = join(here, "interaction-latency-before.json");
  // --write-before records this run as the numbers to compare later runs with (done once, before the fixes)
  if (flags.includes("--write-before")) {
    const kept = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8")) : {};
    writeFileSync(baselineFile, `${JSON.stringify({ ...kept, [viewport.name]: after }, null, 2)}\n`);
  }
  const before = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, "utf8"))[viewport.name] : null;
  const failures = [
    ...rounds.flatMap((x) => x.wrong),
    ...Object.entries(after.interactionMs)
      .filter(([, ms]) => !(ms <= BUDGET.interactionMs))
      .map(([k, ms]) => `${k}: ${ms} ms is above ${BUDGET.interactionMs} ms`),
    ...after.longTasksOver100.map((t) => `${t.where}: ${t.count} long tasks above ${BUDGET.longTaskMs} ms, the longest ${t.maxMs} ms`),
  ];
  const results = {
    generatedAt: new Date().toISOString(),
    budget: BUDGET,
    viewport: viewport.name,
    fixture: { name: FIXTURE, pictures: 640, frames: 12 },
    repeat,
    before,
    after,
    failures,
    rounds,
  };
  writeFileSync(join(out, `results-${viewport.name}.json`), `${JSON.stringify(results, null, 2)}\n`);
  writeFileSync(join(out, "results.json"), `${JSON.stringify(results, null, 2)}\n`);
  for (const [k, ms] of Object.entries(after.interactionMs))
    console.log(ms <= BUDGET.interactionMs ? "ok  " : "FAIL", `${String(ms).padStart(5)} ms`, k, before?.interactionMs?.[k] !== undefined ? `(before ${before.interactionMs[k]} ms)` : "");
  console.log("first render (ms):", JSON.stringify(after.firstRenderMs), "longest long task:", Math.round(after.longestLongTaskMs), "ms");
  console.log(failures.length ? `${failures.length} above the budget` : "within the budget", `results in ${join(out, "results.json")}`);
  process.exitCode = failures.length ? 1 : 0;
} finally {
  await browser?.close();
  server.close();
}
