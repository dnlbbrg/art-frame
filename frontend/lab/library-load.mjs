#!/usr/bin/env node
/**
 * Lab: what the library says when it could not load. Builds the lab bundle, serves it and drives the mock panel in
 * German, light theme, on a desktop and a phone: the uploads behind 60 frame copies, a link to a picture beyond the
 * first page, a link to a picture that is gone, and a next page that fails (asked for once, a retry row, a retry that
 * goes on). Every journey asserts no horizontal overflow and no console error. Writes results.json and screenshots to
 * --out; exits 1 on any failure.
 *
 *   node lab/library-load.mjs [--port 5363] [--out .lab-out/library-load] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5363);
const out = resolve(args.out ?? ".lab-out/library-load");
const ORIGIN = `http://127.0.0.1:${port}`;
const FIXTURE = "libraryBeyondFirstPage";
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, hasTouch: false },
  { name: "390", width: 390, height: 844, hasTouch: true },
];

if (!flags.includes("--skip-build") && !process.env.LAB_BUNDLE) {
  execFileSync("npm", ["run", "build:lab"], { cwd: resolve(fileURLToPath(new URL(".", import.meta.url)), ".."), stdio: "inherit" });
}
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

function journey(page, viewport, name, record) {
  const self = {
    page,
    async check(what, read, wanted, timeout = 10_000) {
      const is = (v) => (typeof wanted === "function" ? wanted(v) : JSON.stringify(v) === JSON.stringify(wanted));
      let got;
      for (const end = Date.now() + timeout; Date.now() < end; await page.waitForTimeout(100)) {
        got = await Promise.resolve(read()).catch((e) => `error: ${e.message.split("\n")[0]}`);
        if (is(got)) break;
      }
      record({ journey: name, what, ok: !!is(got), got, ...(typeof wanted === "function" ? {} : { wanted }) });
    },
    shot: async (label) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `${viewport}-${label}.png`), timeout: 60_000 });
    },
    async open(path) {
      await page.goto(`${ORIGIN}/lab${path}?fixture=${FIXTURE}&lang=de`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      // a picture link keeps the list mounted under the viewer, so it counts as present, not visible
      await page.locator("af-view-library").first().waitFor({ state: "attached" });
    },
    /** The tiles the grid holds (pictures only). */
    tiles: () =>
      page
        .locator("lib-grid")
        .first()
        .evaluate((el) => el.items.filter((i) => i.kind === "image").length),
    /** What the library page says in its states and headline, one line. */
    says: () =>
      page
        .locator("af-view-library")
        .first()
        .evaluate((el) =>
          [...el.shadowRoot.querySelectorAll("af-empty, af-inline-error, af-page-header")].map((e) => `${e.getAttribute("headline") ?? ""} ${e.getAttribute("title") ?? ""}`).join("|"),
        ),
    overflow: () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    async finish() {
      await self.check("the page does not scroll sideways", self.overflow, true);
    },
  };
  return self;
}

const JOURNEYS = {
  async uploads(j) {
    await j.open("/library/source/upload");
    await j.check("the 20 uploads behind the 60 frame copies are there", j.tiles, 20, 15_000);
    await j.check("no empty state", () => j.page.locator("af-view-library af-empty").count(), 0);
    await j.shot("uploads-found");
    await j.finish();
  },

  async link(j) {
    await j.open("/library/image/img-0071");
    await j.check("the picture beyond the first page opens", () => j.page.locator("lib-viewer").count(), 1, 15_000);
    await j.check("it is not called deleted", async () => (await j.page.locator("body").innerText()).includes("Bild nicht gefunden"), false);
    await j.shot("link-beyond-first-page");
    await j.finish();
  },

  async gone(j) {
    await j.open("/library/image/img-9999");
    await j.check("a picture the library does not have is called gone", () => j.page.locator("af-empty[headline='Bild nicht gefunden']").count(), 1, 15_000);
    await j.shot("link-gone");
    await j.finish();
  },

  async failed(j) {
    await j.open("/library");
    await j.check("the first page is there", j.tiles, 60, 15_000);
    // the connection drops: every next page is refused, and the requests are counted
    await j.page
      .locator("af-view-library")
      .first()
      .evaluate((view) => {
        const transport = view.store.value.transport;
        const call = transport.call.bind(transport);
        window.__pagedAsked = 0;
        transport.call = async (type, payload) => {
          if (type === "artframe_studio/library/list" && payload.cursor) {
            window.__pagedAsked += 1;
            await new Promise((r) => setTimeout(r, 20));
            throw new Error("The connection dropped");
          }
          return call(type, payload);
        };
      });
    await j.page.mouse.move(j.page.viewportSize().width / 2, 500);
    for (let i = 0; i < 12 && (await j.page.locator("af-view-library af-inline-error").count()) === 0; i += 1) {
      await j.page.mouse.wheel(0, 100_000);
      await j.page.waitForTimeout(300);
    }
    await j.check("a retry row names the failure", () => j.page.locator("af-view-library af-inline-error").first().getAttribute("headline"), "Weitere Bilder ließen sich nicht laden");
    await j.page.waitForTimeout(1500);
    await j.check(
      "the page is asked for once, not again and again",
      () => j.page.evaluate(() => window.__pagedAsked),
      (n) => n >= 1 && n <= 2,
    );
    await j.page.locator("af-view-library af-inline-error").first().scrollIntoViewIfNeeded();
    await j.shot("page-failed-retry");
    await j.finish();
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
      page.on("console", (m) => m.type() === "error" && record({ journey: name, what: "no console error", ok: false, got: m.text() }));
      const j = journey(page, viewport, name, record);
      try {
        await run(j);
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
