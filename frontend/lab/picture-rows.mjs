#!/usr/bin/env node
/**
 * Lab: picture grids keep one rhythm when one title wraps and its neighbour's does not. Drives the mock panel in German,
 * light theme, on a desktop and a phone, and asserts bounding boxes: in the frame picker every row starts the same
 * distance below the one before, and every tile has the same height as its neighbour in the row (the mock library holds
 * one, two and three line titles side by side); in the library every caption band has one height. Writes results.json and
 * screenshots to --out; exits 1 on any failure.
 *
 *   node lab/picture-rows.mjs [--port 5365] [--out .lab-out/picture-rows] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5365);
const out = resolve(args.out ?? ".lab-out/picture-rows");
const ORIGIN = `http://127.0.0.1:${port}`;
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, hasTouch: false },
  { name: "390", width: 390, height: 844, hasTouch: true },
];
/** A layout rounds to a pixel. */
const TOL = 1;

if (!flags.includes("--skip-build") && !process.env.LAB_BUNDLE) {
  execFileSync("npm", ["run", "build:lab"], { cwd: resolve(fileURLToPath(new URL(".", import.meta.url)), ".."), stdio: "inherit" });
}
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

/** The distinct values of `list` that differ by more than the tolerance, in order. */
const distinct = (list) => list.reduce((acc, v) => (acc.some((a) => Math.abs(a - v) <= TOL) ? acc : [...acc, v]), []);

async function open(page, path) {
  await page.goto(`${ORIGIN}/lab${path}?fixture=default&lang=de`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1200);
}

const JOURNEYS = {
  /** The frame picker: its tiles sit in a grid whose rows follow their tallest caption. */
  async picker(page, check, shot) {
    await open(page, "/frames/AA0000000003");
    await page.locator("af-frame-detail af-button[variant=primary]").first().click();
    await page.waitForTimeout(2000);
    // the visible tiles only: the closed copies of the picker elsewhere on the page have no box
    const tiles = () =>
      page.locator("af-frame-picker .tile").evaluateAll((els) =>
        els
          .map((el) => el.getBoundingClientRect())
          .filter((r) => r.height > 0)
          .map((r) => ({ top: r.top, height: r.height })),
      );
    await check("the picker shows a grid of tiles", async () => (await tiles()).length >= 6, true);
    await check("every tile is as tall as the others, wrapped title or not", async () => distinct((await tiles()).map((t) => t.height)).length, 1);
    await check(
      "every row starts the same distance below the one before",
      async () => {
        const tops = distinct((await tiles()).map((t) => t.top));
        return distinct(tops.slice(1).map((top, i) => top - tops[i])).length;
      },
      1,
    );
    await shot("picker");
  },

  /** The library grid: a fixed caption band under every picture (a phone shows no captions at all). */
  async library(page, check, shot) {
    if (page.viewportSize().width < 600) return;
    await open(page, "/library");
    const bands = () => page.locator("af-view-library lib-grid .cell > .caption").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height).filter((h) => h > 0));
    await check("the library shows captions", async () => (await bands()).length >= 6, true);
    await check("every caption band has the same height", async () => distinct(await bands()).length, 1);
    await shot("library");
  },
};

const results = { generatedAt: new Date().toISOString(), checks: [], failures: [] };
const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch();
  for (const { name: viewport, hasTouch, ...size } of VIEWPORTS) {
    for (const [name, run] of Object.entries(JOURNEYS)) {
      const context = await browser.newContext({ viewport: size, hasTouch, locale: "de-DE", colorScheme: "light", reducedMotion: "reduce" });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const record = (check) => {
        results.checks.push({ viewport, ...check });
        console.log(check.ok ? "ok  " : "FAIL", viewport, check.journey, "|", check.what, check.ok ? "" : JSON.stringify(check.got));
      };
      page.on("pageerror", (e) => record({ journey: name, what: "no page error", ok: false, got: String(e) }));
      const check = async (what, read, wanted) => {
        let got;
        for (const end = Date.now() + 10_000; Date.now() < end; await page.waitForTimeout(100)) {
          got = await Promise.resolve(read()).catch((e) => `error: ${e.message.split("\n")[0]}`);
          if (JSON.stringify(got) === JSON.stringify(wanted)) break;
        }
        record({ journey: name, what, ok: JSON.stringify(got) === JSON.stringify(wanted), got, wanted });
      };
      const shot = (label) => page.screenshot({ path: join(out, `${viewport}-${label}.png`), timeout: 60_000 });
      try {
        await run(page, check, shot);
      } catch (e) {
        record({ journey: name, what: "ran to its end", ok: false, got: String(e.message).split("\n").slice(0, 3).join(" ") });
        await page.screenshot({ path: join(out, `${viewport}-${name}-stuck.png`) }).catch(() => undefined);
      }
      await context.close();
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
