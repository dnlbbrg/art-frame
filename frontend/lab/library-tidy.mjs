#!/usr/bin/env node
/**
 * Lab: the library tidy and the near duplicate compare sheet. Builds the lab bundle, serves it and drives the mock
 * panel in German, light theme, on a desktop and a phone: the notice, the check, the preview, keeping a group apart,
 * the run, closing the sheet with Esc without stopping it, pause, done, dismissing, a run that left pictures held, a
 * failed run, a tidy library, a restored upload, a near upload and the merge. The focus is asserted on the sheet's
 * heading and back on the notice's action.
 * Every journey asserts no horizontal overflow and no console error. Writes results.json and screenshots to --out;
 * exits 1 on any failure.
 *
 *   node lab/library-tidy.mjs [--port 5362] [--out .lab-out/library-tidy] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5362);
const out = resolve(args.out ?? ".lab-out/library-tidy");
const ORIGIN = `http://127.0.0.1:${port}`;
const VIEWPORTS = [
  { name: "1280", width: 1280, height: 800, hasTouch: false },
  { name: "390", width: 390, height: 844, hasTouch: true },
];
/** The mock's run ticks in real time: a check or an apply takes several seconds. */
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
    shot: async (label) => {
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(out, `${viewport}-${label}.png`), timeout: 60_000 });
    },
    notice: () => page.locator('af-notice[data-notice="tidy"]').first(),
    near: () => page.locator('af-notice[data-notice="near"]').first(),
    button: (action) => page.locator(`af-button[data-action="${action}"]`).first(),
    sheetText: () =>
      page
        .locator("lib-tidy-layer af-sheet[open]")
        .first()
        .evaluate((el) =>
          [...el.children]
            .map((c) => c.textContent)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim(),
        ),
    bar: () =>
      page
        .locator("af-progress-line")
        .first()
        .evaluate((el) => el.shadowRoot?.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow") ?? null),
    attr: (loc, name) => loc.getAttribute(name),
    /** The sheet's own heading, where a keyboard user stands after it opens. */
    heading: () => page.locator("lib-tidy-layer af-sheet h2").first(),
    sheetOpen: () => page.locator("lib-tidy-layer af-sheet[open]").count(),
    /** Whether the focus sits on `loc` or inside it, through every shadow root. */
    hasFocus: (loc) =>
      loc.evaluate((el) => {
        let a = document.activeElement;
        while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
        return !!a && (a === el || el.contains(a) || !!el.shadowRoot?.contains(a));
      }),
    /** Whether `loc` is what a click on its centre would hit: nothing, a closing sheet included, lies over it. */
    uncovered: (loc) =>
      loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
        let hit = document.elementFromPoint(x, y);
        while (hit?.shadowRoot) {
          const inner = hit.shadowRoot.elementFromPoint(x, y);
          if (!inner || inner === hit) break;
          hit = inner;
        }
        return !!hit && (hit === el || el.contains(hit) || !!el.shadowRoot?.contains(hit));
      }),
    noticeAction: () => page.locator('af-notice[data-notice="tidy"] af-button').first(),
    toasts: () => page.locator("af-toast").evaluateAll((all) => all.map((el) => (el.shadowRoot?.textContent ?? "").replace(/\s+/g, " ").trim()).join(" | ")),
    async open(path, { fixture = "default", lang = "de", dark = false } = {}) {
      await page.goto(`${ORIGIN}/lab${path}?fixture=${fixture}&lang=${lang}${dark ? "&dark=1" : ""}`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.locator("af-view-library").first().waitFor();
      await page.waitForTimeout(1200);
    },
    /** The page does not scroll sideways and the sheet fits its panel. */
    overflow: () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    async finish() {
      await self.check("the page does not scroll sideways", self.overflow, true);
    },
  };
  return self;
}

/** From the preview to done: the notice, the check, the preview, groups, the run. */
async function preview(j, { fixture = "tidyFresh", lang = "de", dark = false } = {}) {
  await j.open("/library", { fixture, lang, dark });
  await j.button("preview").click();
  await j.check("the check ends in the preview", () => j.button("apply").count(), 1, RUN_MS);
}

const JOURNEYS = {
  async notice(j) {
    await j.open("/library", { fixture: "tidyFresh" });
    await j.check("the offer names the tidy", () => j.attr(j.notice(), "text"), "Die Bibliothek lässt sich aufräumen.");
    await j.check("one help mark in the row", () => j.notice().locator("af-help").count(), 1);
    await j.shot("tidy-notice");
    await j.button("preview").click();
    await j.check("the sheet opens with a determinate progress bar", async () => (await j.bar()) !== null, true);
    const a = Number(await j.bar());
    await j.check(
      "the bar grows between two reads",
      async () => Number(await j.bar()),
      (n) => n > a,
      20_000,
    );
    await j.check("the sheet heading has the focus", () => j.hasFocus(j.heading()), true);
    await j.shot("tidy-checking");
    await j.check("the preview has four sections", async () => (await j.page.locator("lib-tidy-layer h3").allInnerTexts()).join("|"), "Speicherplatz|Titel|Doppelte Bilder|Was mitgeht", RUN_MS);
    await j.check("five title rows", () => j.page.locator("lib-tidy-layer .titles li").count(), 5);
    await j.check("three groups", () => j.page.locator("lib-tidy-layer [role=group]").count(), 3);
    await j.check("the footer offers Aufräumen", async () => (await j.button("apply").innerText()).trim(), "Aufräumen");
    await j.shot("tidy-preview");
    await j.page.locator("lib-tidy-layer [data-section=groups]").scrollIntoViewIfNeeded();
    await j.check("each group marks its keeper", () => j.page.locator("lib-tidy-layer [role=group] af-chip", { hasText: "Bleibt" }).count(), 3);
    await j.shot("tidy-preview-groups");
    await j.button("keep-apart").click();
    await j.check("keeping a group apart leaves two", () => j.page.locator("lib-tidy-layer [role=group]").count(), 2);
    await j.shot("tidy-keep-apart");
    await j.button("apply").locator("button").focus();
    await j.page.keyboard.press("Enter");
    await j.check("the run says it goes on in Home Assistant", j.sheetText, (t) => t.includes("Du kannst das Fenster schließen."));
    await j.check("the footer offers Anhalten", async () => (await j.button("stop").innerText()).trim(), "Anhalten");
    await j.shot("tidy-running");
    await j.check("the focus stays in the sheet when its button goes", () => j.hasFocus(j.heading()), true);
    await j.page.keyboard.press("Escape");
    await j.check("Esc closes the sheet", j.sheetOpen, 0);
    await j.check("the run goes on and the notice says so", () => j.attr(j.notice(), "text"), "Die Bibliothek wird aufgeräumt.");
    await j.check("the focus is back on the notice's action", () => j.hasFocus(j.noticeAction()), true);
    await j.check("nothing covers the notice's action", () => j.uncovered(j.noticeAction()), true);
    await j.noticeAction().click();
    await j.check("the sheet opens on the run again", () => j.button("stop").count(), 1);
    await j.button("stop").click();
    await j.check("paused", j.sheetText, (t) => t.includes("Angehalten nach"));
    await j.check("the footer offers Fortsetzen", async () => (await j.page.locator('lib-tidy-layer af-button[data-action="resume"]').innerText()).trim(), "Fortsetzen");
    await j.shot("tidy-paused");
    await j.page.locator('lib-tidy-layer af-button[data-action="resume"]').click();
    await j.check(
      "done lists what it did",
      j.sheetText,
      (t) => t.includes("Aufgeräumt.") && t.includes("Fotos kleiner gespeichert") && t.includes("Titel gesetzt") && t.includes("doppelte Bilder im Papierkorb"),
      RUN_MS,
    );
    await j.shot("tidy-done");
    await j.heading().focus();
    await j.page.keyboard.press("Escape");
    await j.check("Esc closes the sheet", j.sheetOpen, 0);
    await j.check("the done notice is ok", () => j.attr(j.notice(), "tone"), "ok");
    await j.check("the focus is back on the notice's action", () => j.hasFocus(j.noticeAction()), true);
    await j.check("nothing covers the notice's action", () => j.uncovered(j.noticeAction()), true);
    await j.shot("tidy-done-notice");
    await j.button("dismiss").click();
    await j.check("dismissed: no notice", () => j.notice().count(), 0);
    await j.check("dismissed: the sheet stays closed", j.sheetOpen, 0);
    await j.shot("tidy-dismissed");
    await j.finish();
  },

  async failed(j) {
    await j.open("/library", { fixture: "tidyFailed" });
    await j.check("the notice is danger", () => j.attr(j.notice(), "tone"), "danger");
    await j.button("show").click();
    await j.check(
      "the sheet names the reason and offers a retry",
      () => j.page.locator("lib-tidy-layer af-inline-error").first().getAttribute("message"),
      "Auf dem Server ist nicht genug Platz frei. Schaffe Platz und versuche es erneut.",
    );
    await j.shot("tidy-failed");
    await j.finish();
  },

  /** A finished run left two pictures held: after Fertig the notice counts them and its preview starts a new check. */
  async held(j) {
    await j.open("/library", { fixture: "tidyHeld" });
    await j.check("the finished run is offered as done", () => j.attr(j.notice(), "tone"), "ok");
    await j.button("dismiss").click();
    await j.check("the held pictures are counted", () => j.attr(j.notice(), "text"), "2 Bilder sind noch nicht aufgeräumt.");
    await j.shot("tidy-held");
    await j.button("preview").click();
    await j.check("the sheet checks again and does not show the old run", j.sheetText, (t) => !t.includes("Aufgeräumt.") && t.length > 0);
    await j.check("the check ends in the preview with Aufräumen", () => j.button("apply").count(), 1, RUN_MS);
    await j.shot("tidy-held-preview");
    await j.finish();
  },

  async clean(j) {
    await j.open("/library", { fixture: "tidyClean" });
    await j.check("a tidy library carries no notice", () => j.notice().count(), 0);
    await j.shot("tidy-clean");
    await j.finish();
  },

  /** A picture from the trash is uploaded again into an album: it comes back there, no second tile. */
  async restored(j) {
    await j.open("/library/album/album-natur");
    const known = file("Wiederkehr.png", 7);
    const bar = () => j.page.locator('af-toolbar af-icon-button[icon="upload"]');
    const send = async () => {
      const [chooser] = await Promise.all([
        j.page.waitForEvent("filechooser"),
        bar()
          .click()
          .then(() => (j.narrow ? j.page.locator("af-sheet[open] af-list-item").first().click() : undefined)),
      ]);
      await chooser.setFiles([known]);
    };
    await send();
    await j.check("the first upload arrives", j.toasts, (t) => t.includes("1 Bild zu „Natur“ hinzugefügt"));
    await j.page.evaluate(async () => {
      const s = document.querySelector("artframe-studio-panel").store;
      const image = s.library({ view: "all" }).images.find((i) => i.title === "Wiederkehr");
      await s.actions.trashImages([image.id]);
    });
    await j.page.waitForTimeout(6_000);
    await send();
    await j.check("it was in the trash and is now in the album", j.toasts, (t) => t.includes("„Wiederkehr“ lag im Papierkorb und ist jetzt in „Natur“"));
    await j.check(
      "no second tile",
      () =>
        j.page.evaluate(
          () =>
            document
              .querySelector("artframe-studio-panel")
              .store.library({ view: "all" })
              .images.filter((i) => i.title === "Wiederkehr" && !i.trashed_at).length,
        ),
      1,
    );
    await j.shot("upload-restored");
    await j.finish();
  },

  async near(j) {
    await j.open("/library");
    const [chooser] = await Promise.all([
      j.page.waitForEvent("filechooser"),
      j.page
        .locator('af-toolbar af-icon-button[icon="upload"]')
        .click()
        .then(() => (j.narrow ? j.page.locator("af-sheet[open] af-list-item").first().click() : undefined)),
    ]);
    await chooser.setFiles([file("near-sunset.png", 5)]);
    await j.check(
      "the near notice names the picture",
      () => j.attr(j.near(), "text"),
      (t) => typeof t === "string" && t.startsWith("„near-sunset“ sieht aus wie"),
    );
    await j.shot("upload-near");
    await j.near().locator("af-button").click();
    await j.check(
      "the compare sheet shows the pair with both actions",
      async () => [await j.page.locator("lib-compare-layer [role=group]").count(), await j.button("merge").count(), await j.button("keep-both").count()],
      [1, 1, 1],
    );
    await j.shot("merge-compare");
    await j.button("merge").click();
    await j.check("the toast names the copy and offers undo", j.toasts, (t) => t.includes("Zusammengeführt.") && t.includes("Rückgängig"));
    await j.check("the sheet closed", () => j.page.locator("lib-compare-layer[open]").count(), 0);
    await j.shot("merge-done");
    await j.finish();
  },

  async english(j) {
    if (j.narrow) return;
    await preview(j, { lang: "en" });
    await j.check("English heading", () => j.page.locator("lib-tidy-layer af-sheet[open]").getAttribute("heading"), "Tidy the library");
    await j.shot("tidy-preview-en");
    await j.finish();
  },

  async dark(j) {
    if (j.narrow) return;
    await preview(j, { dark: true });
    await j.shot("tidy-preview-dark");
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
