#!/usr/bin/env node
/**
 * Lab: what lines up in the library. Drives the mock panel in German, light theme, on a desktop (1280) and a phone (390)
 * and asserts bounding boxes, not pictures: the body of the tidy and the compare sheet starts on the heading's edge (the
 * body is inset once, the action under a group has no padding of its own); the search field has room for its
 * placeholder next to the open docked sheet; the library header is one row on one baseline; the upload toast does not
 * cover the now-playing card and the drop frame keeps its tiles.
 * Writes results.json and, with `--shots`, one screenshot per journey to --out; exits 1 on any failure.
 *
 *   node lab/library-alignment.mjs [--port 5364] [--out .lab-out/library-alignment] [--only sheet-edge,...] [--shots] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";
import { headerRow } from "./library-header-row.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5364);
const out = resolve(args.out ?? ".lab-out/library-alignment");
const only = args.only ? new Set(args.only.split(",")) : null;
const shots = flags.includes("--shots");
const ORIGIN = `http://127.0.0.1:${port}`;
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, hasTouch: false },
  { name: "390", width: 390, height: 844, hasTouch: true },
];
/** What counts as the same edge or the same line: a layout rounds to a pixel. */
const TOL = 1;
/** The mock's check takes several seconds. */
const RUN_MS = 60_000;

if (!flags.includes("--skip-build") && !process.env.LAB_BUNDLE) {
  execFileSync("npm", ["run", "build:lab"], { cwd: resolve(fileURLToPath(new URL(".", import.meta.url)), ".."), stdio: "inherit" });
}
if (!existsSync(join(bundle, "artframe-studio.js"))) {
  console.error("No bundle found. Run `npm run build:lab` first.");
  process.exit(1);
}
mkdirSync(out, { recursive: true });

/** The same name and size are the same bytes for the mock, as for the library; the content is a tiny valid PNG. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const file = (name, size) => ({ name, mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.alloc(size)]) });

function journey(page, viewport, name, record) {
  const self = {
    page,
    narrow: page.viewportSize().width < 600,
    async check(what, read, wanted, timeout = 10_000) {
      const is = (v) => (typeof wanted === "function" ? wanted(v) : JSON.stringify(v) === JSON.stringify(wanted));
      let got;
      for (const end = Date.now() + timeout; Date.now() < end; await page.waitForTimeout(100)) {
        got = await Promise.resolve(read()).catch((e) => `error: ${e.message.split("\n")[0]}`);
        if (is(got)) break;
      }
      record({ journey: name, what, ok: !!is(got), got, ...(typeof wanted === "function" ? {} : { wanted }) });
    },
    async shot(label) {
      if (!shots) return;
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `${viewport}-${name}-${label}.png`), timeout: 60_000 });
    },
    /** The left edge of what a person sees of `loc`: the label of a button without a box (quiet, link), the first letter of a text, else the box. */
    inkLeft: (loc) =>
      loc.first().evaluate((el) => {
        const label = el.shadowRoot?.querySelector(".label");
        if (label && ["quiet", "link"].includes(el.getAttribute("variant"))) return label.getBoundingClientRect().left;
        if (/^(P|H[1-6])$/.test(el.tagName) || el.classList.contains("lead")) {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().left;
        }
        return el.getBoundingClientRect().left;
      }),
    left: async (loc) => (await loc.first().boundingBox()).x,
    async open(path, { fixture = "default", view = "af-view-library" } = {}) {
      await page.goto(`${ORIGIN}/lab${path}?fixture=${fixture}&lang=de`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.locator(view).first().waitFor();
      await page.waitForTimeout(1200);
    },
    /** The page does not scroll sideways. */
    overflow: () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    async finish() {
      await self.check("the page does not scroll sideways", self.overflow, true);
    },
  };
  return self;
}

/** Every listed edge stands on the heading's edge, within a pixel. */
async function onHeadingEdge(j, what, heading, edges) {
  const wanted = await j.left(heading);
  for (const [label, loc] of edges) {
    await j.check(`${what}: ${label} starts on the heading's edge`, async () => Math.abs((await j.inkLeft(loc)) - wanted) <= TOL, true);
  }
}

/** What the search field has: the room inside its input and the width its placeholder needs (the page's own font). */
const searchRoom = (page) =>
  page
    .locator("af-view-library af-field.search")
    .first()
    .evaluate((field) => {
      const input = field.shadowRoot.querySelector("input");
      const cs = getComputedStyle(input);
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = cs.font;
      return { room: input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), needed: ctx.measureText(input.placeholder).width };
    });

/** Real drag events with a DataTransfer that holds files, fired on the element like the browser does. */
async function drag(page, target, type, names = ["x.png"]) {
  const transfer = await page.evaluateHandle((list) => {
    const t = new DataTransfer();
    for (const name of list) t.items.add(new File([new Uint8Array([1, 2, 3, name.length])], name, { type: "image/png" }));
    return t;
  }, names);
  await target.dispatchEvent(type, { dataTransfer: transfer });
}

/** The boxes `a` and `b` (left, top, right, bottom) overlap by more than a pixel. */
const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

const JOURNEYS = {
  /** The tidy preview and the compare sheet: the body is inset once, so the heading, the text and the actions share one edge. */
  async "sheet-edge"(j) {
    await j.open("/library", { fixture: "tidyFresh" });
    await j.page.locator('af-button[data-action="preview"]').first().click();
    await j.page.locator('af-button[data-action="apply"]').first().waitFor({ timeout: RUN_MS });
    const tidy = j.page.locator("lib-tidy-layer af-sheet[open]");
    await onHeadingEdge(j, "tidy sheet", tidy.locator("h2"), [
      ["a section heading", tidy.locator("h3").first()],
      ["the group's first picture", tidy.locator("[role=group] af-thumb").first()],
      ["the keep apart action", tidy.locator('af-button[data-action="keep-apart"]').first()],
    ]);
    await j.shot("tidy");
    await j.page.locator('af-button[data-action="cancel"]').first().click();

    await j.open("/library");
    const [chooser] = await Promise.all([
      j.page.waitForEvent("filechooser"),
      j.page
        .locator('af-toolbar af-icon-button[icon="upload"]')
        .click()
        .then(() => (j.narrow ? j.page.locator("af-sheet[open] af-list-item").first().click() : undefined)),
    ]);
    await chooser.setFiles([file("near-sunset.png", 5)]);
    await j.page.locator('af-notice[data-notice="near"] af-button').first().click();
    const compare = j.page.locator("lib-compare-layer af-sheet[open]");
    await compare.locator("[role=group]").first().waitFor();
    await onHeadingEdge(j, "compare sheet", compare.locator("h2"), [
      ["the lead text", compare.locator(".lead")],
      ["the pair's first picture", compare.locator("[role=group] af-thumb").first()],
      ["the merge action", compare.locator('af-button[data-action="merge"]')],
    ]);
    await j.shot("compare");
    await j.finish();
  },

  /**
   * Loading files into an open album: the frame around the picture area stands clear of the first tile and the grid's
   * right edge, the album row in the rail rings in the accent (not in near black ink), and the upload notice does not cover the
   * delivery dock.
   */
  async "upload-overlays"(j) {
    if (j.narrow) return;
    await j.open("/library/album/album-natur");
    const layer = j.page.locator('section.layer[data-state="active"]');
    const main = layer.locator(".main:not([inert])").first();
    await drag(j.page, main, "dragenter");
    await drag(j.page, main, "dragover");
    await j.page.waitForTimeout(400);
    const gaps = () =>
      layer
        .locator(".mains")
        .first()
        .evaluate((mains) => {
          const cs = getComputedStyle(mains, "::after");
          const box = mains.getBoundingClientRect();
          const frame = {
            left: box.left + parseFloat(cs.marginLeft),
            right: box.right - parseFloat(cs.marginRight),
            width: parseFloat(cs.borderLeftWidth),
          };
          const grid = mains.querySelector(".main:not([inert]) lib-grid");
          const tile = grid.shadowRoot.querySelector("af-thumb, .tile, [data-id]") ?? grid;
          const first = tile.getBoundingClientRect();
          const all = grid.getBoundingClientRect();
          return { left: first.left - (frame.left + frame.width), right: frame.right - frame.width - all.right };
        });
    await j.check("the frame stands clear of the first tile", async () => (await gaps()).left >= 8, true);
    await j.check("the frame stands clear of the grid's right edge", async () => (await gaps()).right >= 8, true);
    await j.shot("frame");
    await drag(j.page, main, "drop", ["Fjord.png", "Wiese.png"]);
    const dockAndToast = () =>
      j.page.evaluate(() => {
        const deep = (root, acc = []) => {
          for (const el of root.querySelectorAll("*")) {
            acc.push(el);
            if (el.shadowRoot) deep(el.shadowRoot, acc);
          }
          return acc;
        };
        const all = deep(document);
        const rect = (el) => {
          const { left, top, right, bottom } = el.getBoundingClientRect();
          return { left, top, right, bottom };
        };
        const toast = all.find((e) => e.localName === "af-toast")?.shadowRoot.querySelector(".toast");
        const dock = all.find((e) => e.localName === "af-dock")?.shadowRoot.querySelector(".summary");
        return toast && dock ? { toast: rect(toast), dock: rect(dock) } : null;
      });
    // null until both show: the check waits for the notice
    await j.check(
      "the upload notice does not cover the delivery dock",
      async () => {
        const both = await dockAndToast();
        return both && !overlaps(both.toast, both.dock);
      },
      true,
    );
    await j.shot("notice");

    await j.page.waitForTimeout(6000);
    const row = layer.locator('lib-rail .row[data-album="album:album-reisen"]');
    await drag(j.page, row, "dragenter");
    await drag(j.page, row, "dragover");
    await j.check(
      "the album row under the files rings in the accent",
      async () => {
        const [r, g, b] = (await row.evaluate((el) => getComputedStyle(el, "::after").outlineColor)).match(/\d+(\.\d+)?/g).map(Number);
        return r > 150 && g < 90 && b < 90;
      },
      true,
    );
    await j.shot("rail");
  },

  "header-row": headerRow,

  /**
   * The docked sheet narrows the page, and so does a medium window: the search field keeps the room for its placeholder.
   * Next to the docked sheet the whole toolbar is still one line; in a medium window what does not fit wraps whole.
   */
  async "search-room"(j) {
    if (j.narrow) return;
    const cases = [
      { width: 1280, sheet: true },
      { width: 1100, sheet: true },
      { width: 900, sheet: false },
      { width: 700, sheet: false },
    ];
    for (const { width, sheet } of cases) {
      const what = `${width} px${sheet ? " with the sheet open" : ""}`;
      await j.page.setViewportSize({ width, height: 800 });
      await j.open("/library", { fixture: "tidyFresh" });
      if (sheet) {
        await j.page.locator('af-button[data-action="preview"]').first().click();
        await j.page.locator("lib-tidy-layer af-sheet[open]").waitFor();
        await j.page.waitForTimeout(800);
      }
      await j.check(
        `${what}: the placeholder is not clipped`,
        async () => {
          const { room, needed } = await searchRoom(j.page);
          return room >= needed;
        },
        true,
      );
      if (width === 1280) {
        await j.check(
          `${what}: the toolbar stays on one line`,
          () =>
            j.page
              .locator("af-view-library .bar")
              .first()
              .evaluate((bar) => {
                const middles = [...bar.children].map((c) => (c.getBoundingClientRect().top + c.getBoundingClientRect().bottom) / 2);
                return Math.max(...middles) - Math.min(...middles) <= 2;
              }),
          true,
        );
      }
      await j.check(`${what}: the page does not scroll sideways`, j.overflow, true);
      await j.shot(`${width}`);
    }
  },
};

const results = { generatedAt: new Date().toISOString(), checks: [], failures: [] };
const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch();
  for (const { name: viewport, hasTouch, ...size } of VIEWPORTS) {
    for (const [name, run] of Object.entries(JOURNEYS)) {
      if (only && !only.has(name)) continue;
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
