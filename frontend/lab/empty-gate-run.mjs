#!/usr/bin/env node
/**
 * Runs the layout gate (empty-gate.mjs) on the states of one state file.
 *
 *   LAB_BUNDLE=<dir> node lab/empty-gate-run.mjs --state-file <key> --out <dir> [--port 5190]
 *
 * Loads lab/states/<key>.mjs (entries { name, fixture, route, lang?, act?, gate? }, as lab/serve-and-shoot.mjs),
 * opens each entry at 1440x900 and 768x1024, light and dark, runs `act`, waits for the active layer of the router
 * outlet, gates the page and writes <dir>/gate-results.json. `gate: { dead: true }` on an entry also checks the dead
 * area of an open sheet or dialog (the gate skips it for a full page state: balance and span cover those).
 * `accept: ["d: content spans"]` on an entry records reasons with that prefix as accepted exceptions (row.accepted), not failures.
 * Exits 1 when any case fails or its act throws.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { gate } from "./empty-gate.mjs";
import { startServer, stateFileEntries } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
if (!args["state-file"] || !args.out) {
  console.error("usage: node lab/empty-gate-run.mjs --state-file <key> --out <dir> [--port n]");
  process.exit(2);
}
const out = resolve(args.out);
mkdirSync(out, { recursive: true });
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
];
const entries = await stateFileEntries(args["state-file"]);
const server = await startServer(Number(args.port ?? 5190));
const results = [];
let browser;
try {
  browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    for (const theme of ["light", "dark"]) {
      const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE" });
      for (const entry of entries) {
        const page = await context.newPage();
        const row = { name: entry.name, width: vp.width, theme, lang: entry.lang ?? "de", reasons: [], accepted: [], actError: null };
        try {
          await page.goto(stateUrl(Number(args.port ?? 5190), { fixture: entry.fixture, route: entry.route, dark: theme === "dark", lang: row.lang }), { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForFunction(
            () => {
              const root = document.querySelector("artframe-studio-panel")?.shadowRoot;
              // a shell state (not set up, failed, booting) stands in place of the outlet: its own .boot column is the page
              if (root?.querySelector(".boot .column")) return true;
              const o = root?.querySelector("af-router-outlet");
              return !!o?.shadowRoot?.querySelector('section.layer[data-state="active"] .column > :not(af-skeleton-gate)');
            },
            null,
            { timeout: 8000 },
          );
          if (entry.act) await entry.act(page, { name: `w${vp.width}`, ...vp });
          await page.waitForTimeout(600);
          const found = await gate(page, entry.gate ?? {});
          // `accept: [prefix]` on an entry: reasons starting with a prefix are an accepted exception, kept in the results but not a failure
          row.accepted = found.filter((r) => entry.accept?.some((p) => r.startsWith(p)));
          row.reasons = found.filter((r) => !row.accepted.includes(r));
        } catch (e) {
          row.actError = String(e).split("\n")[0].slice(0, 200);
        } finally {
          await page.close();
        }
        results.push(row);
        const bad = row.actError || row.reasons.length;
        console.log(
          `${bad ? "FAIL" : "ok  "} ${row.name} w${vp.width} ${theme} ${row.lang}${row.actError ? `\n       act: ${row.actError}` : ""}${row.reasons.map((r) => `\n       ${r}`).join("")}${row.accepted.map((r) => `\n       accepted: ${r}`).join("")}`,
        );
      }
      await context.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
}
const failed = results.filter((r) => r.actError || r.reasons.length);
writeFileSync(join(out, "gate-results.json"), JSON.stringify({ generatedAt: new Date().toISOString(), total: results.length, failed: failed.length, results }, null, 2));
console.log(`${results.length - failed.length} of ${results.length} cases pass`);
process.exit(failed.length ? 1 : 0);
