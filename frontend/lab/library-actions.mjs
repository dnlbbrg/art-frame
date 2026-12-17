#!/usr/bin/env node
/**
 * Lab: library actions say what really happened. Drives the mock panel in German, light theme, on a desktop and a phone:
 * a picture the backend keeps is trashed (named, no undo, stays in the viewer), Escape in the album dialog leaves the
 * open picture where it is, a selection over two searches trashes both pictures, a double click on the direct send
 * queues one delivery and shows the button working, and the upload button of an open picture names the album behind it.
 * Every journey asserts no horizontal overflow and no console error. Writes results.json and screenshots to --out;
 * exits 1 on any failure.
 *
 *   node lab/library-actions.mjs [--port 5364] [--out .lab-out/library-actions] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5364);
const out = resolve(args.out ?? ".lab-out/library-actions");
const ORIGIN = `http://127.0.0.1:${port}`;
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
    async open(path, fixture = "default") {
      await page.goto(`${ORIGIN}/lab${path}?fixture=${fixture}&lang=de`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.locator("af-view-library").first().waitFor({ state: "attached" });
    },
    /** Run `fn(view, arg)` in the page on the library view; the store is `view.store.value`. */
    view: (fn, arg) => page.locator("af-view-library").first().evaluate(fn, arg),
    toasts: () =>
      page
        .locator("af-view-library")
        .first()
        .evaluate((view) => view.store.value.state.toasts.map((t) => t.text)),
    overflow: () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    async finish() {
      await self.check("the page does not scroll sideways", self.overflow, true);
    },
  };
  return self;
}

/** The backend keeps every picture it is asked to trash, as it does while a delivery still needs it. */
const refuseTrash = (view) => {
  const transport = view.store.value.transport;
  const call = transport.call.bind(transport);
  transport.call = (type, payload) => (type === "artframe_studio/library/trash" ? Promise.resolve({ trashed: [] }) : call(type, payload));
};
/** The direct send answers after a moment and counts the deliveries asked for. */
const slowSend = (view) => {
  window.__sends = 0;
  view.store.value.actions.send = () => {
    window.__sends += 1;
    return new Promise((ok) => setTimeout(ok, 1500));
  };
};
const firstId = (view, at) => view.store.value.library({ view: "all" }).images.filter((i) => !i.protected)[at ?? 0].id;

const JOURNEYS = {
  async trashRefused(j) {
    await j.open("/library");
    const id = await j.view(firstId);
    await j.open(`/library/image/${id}`);
    await j.page.locator("lib-viewer").first().waitFor();
    await j.view(refuseTrash);
    await j.view(
      (view, picked) =>
        view.shadowRoot.querySelector("lib-viewer").dispatchEvent(new CustomEvent("lib-menu", { detail: { id: "trash", image: view.store.value.image(picked) }, bubbles: true, composed: true })),
      id,
    );
    await j.check("the toast says the picture stays", j.toasts, (t) => t.some((x) => x.includes("wird gerade für einen Rahmen gebraucht und bleibt in der Bibliothek")));
    await j.check("no toast says it was moved", j.toasts, (t) => !t.some((x) => x.includes("in den Papierkorb gelegt")));
    await j.check("the viewer stays open", () => j.page.locator("lib-viewer").count(), 1);
    await j.shot("trash-refused");
    await j.finish();
  },

  async dialogEscape(j) {
    await j.open("/library");
    const id = await j.view(firstId);
    await j.open(`/library/image/${id}`);
    await j.page.locator("lib-viewer").first().waitFor();
    await j.view((view, picked) => view.shadowRoot.querySelector("lib-viewer").dispatchEvent(new CustomEvent("lib-albums", { detail: [picked], bubbles: true, composed: true })), id);
    await j.check(
      "the album dialog is open",
      () => j.page.locator("af-dialog[heading='Zu Album']").first().getAttribute("open"),
      (v) => v !== null,
    );
    await j.shot("dialog-open-over-picture");
    await j.page.keyboard.press("Escape");
    await j.check("the dialog is closed", () => j.page.locator("af-dialog[heading='Zu Album']").first().getAttribute("open"), null);
    await j.check("the picture is still open", () => j.page.locator("lib-viewer").count(), 1);
    await j.check("the address is still the picture's", () => new URL(j.page.url()).pathname, `/lab/library/image/${id}`);
    await j.shot("dialog-closed-picture-stays");
    await j.finish();
  },

  async twoSearches(j) {
    await j.open("/library", "libraryBeyondFirstPage");
    await j.check("the first page is there", () => j.view((view) => view.shadowRoot.querySelector("lib-grid").items.filter((i) => i.kind === "image").length), 60, 15_000);
    // two uploads older than the first page: only their searches load them
    const picks = await j.view(async (view) =>
      (await view.store.value.transport.call("artframe_studio/library/list", { limit: 100 })).images
        .filter((i) => i.source === "upload")
        .slice(2, 4)
        .map((i) => ({ id: i.id, title: i.title })),
    );
    for (const pick of picks) {
      await j.view((view, t) => view.onSearch(t), pick.title);
      await j.check(
        `the search for "${pick.title}" shows only it`,
        () =>
          j.view((view) =>
            view.shadowRoot
              .querySelector("lib-grid")
              .items.filter((i) => i.kind === "image")
              .map((i) => i.image.title),
          ),
        [pick.title],
        15_000,
      );
      await j.view(
        (view, id) => view.shadowRoot.querySelector("lib-grid").dispatchEvent(new CustomEvent("lib-select", { detail: new Set([...view.selected, id]), bubbles: true, composed: true })),
        pick.id,
      );
    }
    await j.check("two pictures are selected", () => j.view((view) => view.selected.size), 2);
    await j.shot("two-searches-two-selected");
    await j.view((view) => view.trash([...view.selected]));
    await j.check("both pictures went to the trash", j.toasts, (t) => t.some((x) => x.includes("2 Bilder in den Papierkorb gelegt")));
    await j.shot("two-searches-trashed");
    await j.finish();
  },

  async doubleSend(j) {
    await j.open("/library", "tileSendOne");
    const id = await j.view(firstId);
    await j.open(`/library/image/${id}`, "tileSendOne");
    await j.page.locator("lib-viewer").first().waitFor();
    await j.view(slowSend);
    const send = j.page.locator("lib-viewer af-button[icon='send']").first();
    await send.click();
    await send.click({ force: true });
    await j.check(
      "the button shows it is working",
      () => send.getAttribute("loading"),
      (v) => v !== null,
    );
    await j.shot("send-working");
    await j.check("one delivery was asked for", () => j.page.evaluate(() => window.__sends), 1);
    await j.check("the button is ready again after the answer", () => send.getAttribute("loading"), null, 5000);
    await j.finish();
  },

  /** Wide only: on a phone the open picture covers the toolbar. */
  async uploadLabel(j) {
    if (j.page.viewportSize().width < 900) return;
    const label = () =>
      j.page.evaluate(() => {
        const find = (root) => {
          for (const el of root.querySelectorAll("*")) {
            if (el.tagName === "AF-TOOLBAR") return el;
            const hit = el.shadowRoot && find(el.shadowRoot);
            if (hit) return hit;
          }
          return null;
        };
        return find(document)?.shadowRoot?.querySelector("af-icon-button[icon='upload']")?.getAttribute("label") ?? null;
      });
    await j.open("/library/album/album-natur");
    await j.check("the album page names the album on the upload icon", label, "In „Natur“ hochladen");
    await j.shot("upload-label-album-page");
    await j.page
      .locator("lib-grid")
      .first()
      .evaluate((g) => g.dispatchEvent(new CustomEvent("lib-open", { detail: g.items.find((i) => i.kind === "image").image.id, bubbles: true, composed: true })));
    await j.page.locator("lib-viewer").first().waitFor();
    await j.check("the open picture says the same", label, "In „Natur“ hochladen");
    await j.shot("upload-label-picture-page");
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
