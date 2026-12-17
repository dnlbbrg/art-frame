#!/usr/bin/env node
/**
 * Lab: loading pictures into the open album. Builds the lab bundle, serves it
 * and drives the mock panel in German, light theme, on a desktop and a phone: the album header with its add menu, the
 * top bar button, real drag and drop events (DataTransfer with files) on the page and on a rail row, the finished and
 * the duplicate notices, the empty album, the phone sheet, and a member who may only add from the library. Asserts
 * pictures in the albums and the notice words, writes results.json and screenshots to --out; exits 1 on any failure.
 *
 *   node lab/album-upload.mjs [--port 5362] [--out .lab-out/album-upload] [--skip-build]
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { chromium } from "playwright";
import { bundle, startServer } from "./lab-common.mjs";

const flags = process.argv.slice(2);
const args = Object.fromEntries([...flags.join(" ").matchAll(/--(\w+) (\S+)/g)].map((m) => [m[1], m[2]]));
const port = Number(args.port ?? 5362);
const out = resolve(args.out ?? ".lab-out/album-upload");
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

/* ------------------------------------------------------------ pictures made here, so every drop is a real PNG */

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => (buf.reduce((c, b) => CRC[(c ^ b) & 0xff] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};
/** A w by h gradient between two colours; `seed` shifts the hue so the pictures differ in the grid. */
function png(w, h, seed) {
  const rows = [];
  for (let y = 0; y < h; y += 1) {
    const row = Buffer.alloc(1 + w * 3);
    for (let x = 0; x < w; x += 1) {
      row[1 + x * 3] = (60 + seed * 47 + (x * 120) / w) % 256;
      row[2 + x * 3] = (90 + seed * 83 + (y * 100) / h) % 256;
      row[3 + x * 3] = (140 + seed * 29 + ((x + y) * 60) / (w + h)) % 256;
    }
    rows.push(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(w, 0);
  header.writeUInt32BE(h, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}
/** The same name and size are the same bytes for the mock, as for the library. */
const file = (name, seed, w = 240 + seed * 6, h = 180) => ({ name: `${name}.png`, mimeType: "image/png", buffer: png(w, h, seed) });

/* ------------------------------------------------------------ one journey on a fresh page */

function journey(page, viewport, name, record) {
  const layer = page.locator('section.layer[data-state="active"]');
  const self = {
    page,
    layer,
    narrow: page.viewportSize().width < 600,
    async check(what, read, wanted) {
      const is = (v) => (typeof wanted === "function" ? wanted(v) : JSON.stringify(v) === JSON.stringify(wanted));
      let got;
      for (const end = Date.now() + 10_000; Date.now() < end; await page.waitForTimeout(80)) {
        got = await Promise.resolve(read()).catch((e) => `error: ${e.message.split("\n")[0]}`);
        if (is(got)) break;
      }
      record({ journey: name, what, ok: !!is(got), got, ...(typeof wanted === "function" ? {} : { wanted }) });
    },
    shot: async (label) => {
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(out, `${viewport}-${label}.png`), timeout: 60_000 });
    },
    main: () => layer.locator(".main:not([inert])").first(),
    toasts: () => page.locator("af-toast").evaluateAll((all) => all.map((el) => (el.shadowRoot?.textContent ?? "").replace(/\s+/g, " ").trim()).join(" | ")),
    row: (album) => layer.locator(`lib-rail .row[data-album="album:${album}"]`),
    /** The picture count of an album: its rail row on a desktop, the toolbar's count line on a phone. */
    async count(album) {
      const text = await (self.narrow ? layer.locator(".top .count") : self.row(album).locator(".count")).first().innerText();
      return Number(text.match(/\d+/)?.[0]);
    },
    /** Real drag events with a DataTransfer that holds the files, fired on the element like the browser does. */
    async drag(target, type, files = [{ name: "x.png", mimeType: "image/png", buffer: png(8, 8, 0) }]) {
      const specs = files.map((f) => ({ name: f.name, type: f.mimeType, data: f.buffer.toString("base64") }));
      const transfer = await page.evaluateHandle((list) => {
        const t = new DataTransfer();
        for (const f of list) t.items.add(new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
        return t;
      }, specs);
      await target.dispatchEvent(type, { dataTransfer: transfer });
    },
    /** Files through the file chooser, which the button or the phone sheet opens. */
    async choose(open, files) {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), open()]);
      await chooser.setFiles(files);
    },
    /**
     * Whether the accent frame around the picture area is closed in what is on screen: a row of accent across the
     * whole width at the bottom of the visible part, and unbroken accent down both sides to it (the sticky search
     * bar sits on the area's edge, an outline under it would leave the sides open there). Read from the pixels. The
     * bottom row must sit on the edge of what the scroller shows (within a pixel or two), not merely somewhere above
     * it: a line stuck above the edge lets the tiles run on through the frame.
     */
    async frameIsClosed(area) {
      const shot = (await page.screenshot({ timeout: 60_000 })).toString("base64");
      // the bottom of what the panel's scroller shows: the nearest scrolling ancestor of the area, across shadow roots
      const edge = await layer
        .locator(".mains")
        .first()
        .evaluate((el) => {
          for (let next = el.parentNode ?? el.host; next; next = next.parentNode ?? next.host) {
            if (next instanceof HTMLElement && ["auto", "scroll"].includes(getComputedStyle(next).overflowY)) return next.getBoundingClientRect().bottom;
          }
          return innerHeight;
        });
      return page.evaluate(
        async ({ data, box, dpr, edge }) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(bitmap, 0, 0);
          const accent = (x, y) => {
            const [r, g, b] = ctx.getImageData(Math.floor(x * dpr), Math.floor(y * dpr), 1, 1).data;
            return r > 140 && g < 70 && b < 70;
          };
          const left = box.x + 1;
          const right = box.x + box.width - 1;
          const top = box.y + 1;
          const limit = Math.min(box.y + box.height, edge) - 1;
          const rowIsAccent = (y) => {
            for (let x = left; x <= right; x += 1) if (!accent(x, y)) return false;
            return true;
          };
          let bottom = null;
          for (let y = limit; y > top + 10 && bottom === null; y -= 1) if (rowIsAccent(y)) bottom = y;
          const gaps = [];
          if (!rowIsAccent(top)) gaps.push("top");
          if (bottom === null) gaps.push("bottom");
          else if (limit - bottom > 2) gaps.push(`bottom ${Math.round(limit - bottom)}px above the visible edge`);
          for (const [name, x] of [
            ["left", left],
            ["right", right],
          ]) {
            for (let y = top; y <= (bottom ?? limit); y += 1) {
              if (!accent(x, y)) {
                gaps.push(`${name}@${Math.round(y)}`);
                break;
              }
            }
          }
          return gaps;
        },
        { data: shot, box: area, dpr: await page.evaluate(() => devicePixelRatio), edge },
      );
    },
    topBarUpload: () => page.locator('af-toolbar af-icon-button[icon="upload"]'),
    async open(path, fixture = "default") {
      await page.goto(`${ORIGIN}/lab${path}?fixture=${fixture}`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await layer.locator("af-view-library").waitFor();
      await page.waitForTimeout(1200);
    },
  };
  return self;
}

const NATUR = "In „Natur“ hochladen";

const JOURNEYS = {
  /** A filled album: the header, the top bar button, the page as a drop target, the rail row, the notices. */
  async filled(j) {
    await j.open("/library/album/album-natur");
    const start = await j.count("album-natur");
    await j.check(
      "the album knows its pictures",
      () => j.count("album-natur"),
      (n) => n > 0,
    );
    await j.check("the top bar button names the album", async () => (await j.topBarUpload().getAttribute("label")) ?? "", NATUR);
    if (j.narrow) {
      await j.shot("album-header");
    } else {
      const add = j.layer.locator('af-page-header af-menu[data-action="add"] af-button');
      await j.check("the header has one add button", async () => (await add.innerText()).trim(), "Bilder hinzufügen");
      await j.check("and no separate import button", () => j.layer.locator("af-page-header af-button").count(), 1);
      await j.shot("album-header");
      await add.click();
      await j.check("its menu offers three ways", async () => (await j.page.getByRole("menuitem").allInnerTexts()).map((t) => t.trim()), ["Hochladen", "Aus der Bibliothek", "Aus Medien importieren"]);
      await j.shot("album-header-menu");
      await j.page.keyboard.press("Escape");
    }

    if (j.narrow) {
      await j.topBarUpload().click();
      await j.check("the phone sheet names the album", () => j.page.locator("af-sheet[open]").getAttribute("heading"), "Zu „Natur“ hinzufügen");
      await j.shot("phone-add-sheet");
      await j.page.keyboard.press("Escape");
      await j.check("the sheet closes", () => j.page.locator("af-sheet[open]").count(), 0);
    }

    // files over the page: the picture area is the target, named by the album
    await j.drag(j.main(), "dragenter");
    await j.drag(j.main(), "dragover");
    await j.check(
      "the picture area is framed as the album's target",
      () =>
        j.layer
          .locator(".mains")
          .first()
          .evaluate((el) => el.className),
      (c) => c.includes("drop") && c.includes("album"),
    );
    await j.check(
      "and says where the files go",
      () =>
        j.layer
          .locator(".drop-line")
          .first()
          .innerText()
          .then((t) => t.split("\n")[0]),
      "In „Natur“ ablegen",
    );
    // the frame stands a space outside the picture area: its box is the area's box grown by the pseudo element's negative margin
    const frameBox = () =>
      j.layer
        .locator(".mains")
        .first()
        .evaluate((el) => {
          const [box, cs] = [el.getBoundingClientRect(), getComputedStyle(el, "::after")];
          const [t, r, b, l] = ["Top", "Right", "Bottom", "Left"].map((side) => parseFloat(cs[`margin${side}`]));
          return { x: box.x + l, y: box.y + t, width: box.width - l - r, height: box.height - t - b };
        });
    await j.check("the frame has no gap on any side", async () => j.frameIsClosed(await frameBox()), []);
    await j.shot("drag-page");
    await j.drag(j.main(), "drop", [file("Fjord", 1), file("Wiese", 2)]);
    await j.check("the pictures are in the album", () => j.count("album-natur"), start + 2);
    await j.check("the notice counts them for the album", j.toasts, (t) => t.includes("2 Bilder zu „Natur“ hinzugefügt"));
    await j.shot("finished-notice");

    // a picture the library holds already, uploaded through the top bar button or the phone sheet
    const upload = async (files) => {
      if (!j.narrow) return j.choose(() => j.topBarUpload().click(), files);
      await j.topBarUpload().click();
      return j.choose(() => j.page.locator("af-sheet[open] af-list-item").first().click(), files);
    };
    const dupe = file("Wald", 3);
    await upload([dupe]);
    await j.check("the first upload is a new picture", () => j.count("album-natur"), start + 3);
    await j.page.waitForTimeout(600);
    await upload([dupe]);
    await j.check("the same picture again is already in the album", j.toasts, (t) => t.includes("„Wald“ ist schon in „Natur“"));
    await j.check("it is not added twice", () => j.count("album-natur"), start + 3);
    await j.shot("duplicate-notice");

    if (j.narrow) return;
    // files onto a rail row: that album takes them, the one on screen stays as it is
    const reisen = await j.count("album-reisen");
    // the two side edges of the row, before and while it is marked: a ring clipped at the rail shows only its top and bottom line
    const box = await j.row("album-reisen").boundingBox();
    const strips = () => Promise.all([box.x, box.x + box.width - 3].map((x) => j.page.screenshot({ clip: { x, y: box.y + box.height * 0.3, width: 3, height: box.height * 0.4 } })));
    const unmarked = await strips();
    await j.drag(j.row("album-reisen"), "dragenter");
    await j.drag(j.row("album-reisen"), "dragover");
    await j.check("the row under the files is marked", () => j.row("album-reisen").getAttribute("data-drop"), "over");
    // a unitless 0 made the ring's inset invalid, so the mark collapsed to a dot; then its sides sat outside the clipped rail
    await j.check(
      "the mark is a ring around the whole row, sides included",
      async () => (await strips()).map((s, i) => !s.equals(unmarked[i])),
      (drawn) => drawn.every(Boolean),
    );
    await j.check(
      "the line names that album",
      () =>
        j.layer
          .locator(".drop-line")
          .first()
          .innerText()
          .then((t) => t.split("\n")[0]),
      "In „Reisen“ ablegen",
    );
    await j.shot("drag-rail-row");
    await j.drag(j.row("album-reisen"), "drop", [dupe]);
    await j.check("the known picture joins the other album, no second copy", () => j.count("album-reisen"), reisen + 1);
    await j.check("and says it was in the library", j.toasts, (t) => t.includes("„Wald“ war schon in der Bibliothek und ist jetzt in „Reisen“"));
    await j.check("the open album did not change", () => j.count("album-natur"), start + 3);
    await j.drag(j.row("album-reisen"), "dragenter");
    await j.drag(j.row("album-reisen"), "drop", [file("Dünen", 4)]);
    await j.check("a new picture dropped there is counted for that album", () => j.count("album-reisen"), reisen + 2);
    await j.check("and named in the notice", j.toasts, (t) => t.includes("1 Bild zu „Reisen“ hinzugefügt"));
  },

  /** An album nobody filled: two ways side by side, and the first upload turns it into a filled album. */
  async empty(j) {
    await j.open("/library/album/album-urlaub");
    const empty = j.layer.locator("af-empty").first();
    await j.check("upload and library side by side", async () => (await empty.locator("af-button").allInnerTexts()).map((t) => t.trim()), ["Hochladen", "Aus der Bibliothek hinzufügen"]);
    await j.check("the hint says files can be dragged onto the page", () => empty.getAttribute("hint"), j.narrow ? "" : "Du kannst Bilder auch auf die Seite ziehen.");
    await j.shot("empty-album");
    // a phone opens its add sheet first, a desktop the file chooser
    const openChooser = async () => {
      await empty.locator("af-button", { hasText: "Hochladen" }).click();
      if (j.narrow) await j.page.locator("af-sheet[open] af-list-item").first().click();
    };
    await j.choose(openChooser, [file("Erstes", 5)]);
    await j.check("the album holds the picture", () => j.count("album-urlaub"), 1);
    await j.check("the notice names the album", j.toasts, (t) => t.includes("1 Bild zu „Urlaub 2026“ hinzugefügt"));
    if (!j.narrow) await j.check("the header now has the add button", () => j.layer.locator('af-page-header af-menu[data-action="add"]').count(), 1);
  },

  /** A member adds pictures from the library only: no upload button, no drop target. */
  async member(j) {
    await j.open("/library/album/album-natur", "nonadmin");
    await j.check("no upload button in the top bar", () => j.topBarUpload().count(), 0);
    if (!j.narrow) {
      const add = j.layer.locator('af-page-header af-button[data-action="add"]');
      await j.check("the header offers the library entry as a plain button", async () => (await add.innerText()).trim(), "Bilder hinzufügen");
      await j.check("without a menu", () => j.layer.locator('af-page-header af-menu[data-action="add"]').count(), 0);
    }
    await j.drag(j.main(), "dragenter");
    await j.page.waitForTimeout(400);
    await j.check("files dragged over the page show no target", () => j.layer.locator(".drop-line").count(), 0);
    await j.shot("member-album");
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
