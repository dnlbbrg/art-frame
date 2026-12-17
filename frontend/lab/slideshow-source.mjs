#!/usr/bin/env node
// Lab: the slideshow source picker (sheet "Diashow", section "Quelle") in two states at 390 and 1440 px.
// `npm run build:lab && node lab/slideshow-source.mjs`. Writes .lab-out/slideshow-source-*.png and prints the left
// inset of each heading of the sheet, measured against the sheet's own left edge.
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

const out = join(dirname(fileURLToPath(import.meta.url)), "../.lab-out");
mkdirSync(out, { recursive: true });
const states = [
  { name: "albums", fixture: "sourceOwnAlbums" },
  { name: "library", fixture: "sourceLibrary" },
];
const widths = [390, 1440];

const server = await startServer(5191);
let browser;
try {
  browser = await chromium.launch();
  for (const width of widths) {
    for (const state of states) {
      const context = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 1, reducedMotion: "reduce", locale: "de-DE" });
      try {
        const page = await context.newPage();
        await page.goto(stateUrl(5191, { fixture: state.fixture, route: "frames/AA0000000003?shows=edit" }), { waitUntil: "networkidle" });
        await page.waitForTimeout(1500);
        const info = await page.evaluate(() => {
          const find = (root) => {
            for (const el of root.querySelectorAll("*")) {
              if (el.localName === "af-shows-editor") return el;
              const inner = el.shadowRoot && find(el.shadowRoot);
              if (inner) return inner;
            }
            return null;
          };
          const ed = find(document.querySelector("artframe-studio-panel").shadowRoot);
          const root = ed.shadowRoot;
          const form = root.querySelector(".form");
          const edge = form.getBoundingClientRect().left;
          const quelle = [...root.querySelectorAll("legend")].find((l) => l.textContent.trim().startsWith("Quelle"));
          quelle.scrollIntoView({ block: "start" });
          const legends = [...root.querySelectorAll("legend")].map((l) => ({ text: l.textContent.trim().replace(/\s+/g, " "), inset: Math.round((l.getBoundingClientRect().left - edge) * 10) / 10 }));
          return { legends, offscreenRows: [...root.querySelectorAll("af-list-item")].filter((r) => r.getBoundingClientRect().left < edge - 0.5).length };
        });
        await page.waitForTimeout(300);
        await page.screenshot({ path: join(out, `slideshow-source-${state.name}-${width}.png`) });
        console.log(`${state.name} ${width}px`, JSON.stringify(info));
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
