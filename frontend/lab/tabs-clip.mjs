#!/usr/bin/env node
/**
 * Lab: the wall's place tabs at 390 px on the mixed fixture (more places than fit). Asserts with real layout:
 *   - the bar scrolls (fwd chevron on, fade on the scroller),
 *   - the fwd chevron cuts no tab label and does not reach the pinned "+" button,
 *   - nothing of the scroller is hit-testable between the chevron and the "+" (no sliver of the next tab).
 * Exits 1 on any failure.
 *
 *   LAB_BUNDLE=<built bundle> node lab/tabs-clip.mjs [--port 5194]
 */
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";

const at = process.argv.indexOf("--port");
const port = at > 0 ? Number(process.argv[at + 1]) : 5194;
const server = await startServer(port);
const browser = await chromium.launch();
const failures = [];
try {
  for (const dark of [0, 1]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", locale: "de-DE" });
    await page.goto(`http://127.0.0.1:${port}/?mock=1&fixture=mixed&dark=${dark}&path=/wall&kit=1&lang=de`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const all = [];
      const deep = (root) => { for (const el of root.querySelectorAll("*")) { all.push(el); if (el.shadowRoot) deep(el.shadowRoot); } };
      deep(document);
      const host = all.find((e) => e.tagName === "AF-WALL-TABS");
      const sr = host.shadowRoot.querySelector("af-segmented-nav").shadowRoot; // the tabs are the shared nav inside the wall adapter
      const box = (e) => e.getBoundingClientRect();
      const fwd = sr.querySelector(".chev.fwd");
      const plus = all.find((e) => e.classList?.contains("add-place"));
      const deepAt = (x, y) => { let el = document.elementFromPoint(x, y); while (el?.shadowRoot) { const n = el.shadowRoot.elementFromPoint(x, y); if (!n || n === el) break; el = n; } return el; };
      const inTabs = (el) => { for (let n = el; n; n = n.parentNode || n.host) if (n === host) return true; return false; };
      const y = box(host).top + box(host).height / 2;
      const strip = [];
      for (let x = box(fwd).right + 0.5; x < box(plus).left - 1; x += 1) strip.push(inTabs(deepAt(x, y)));
      const fwdBox = box(fwd);
      return {
        scrolls: fwd.classList.contains("on") && /fade-end/.test(sr.querySelector(".fade-x").className),
        // a tab that starts left of the chevron and ends under it is cut by it (one that starts under it is just off screen)
        cutByChevron: [...sr.querySelectorAll(".tab")].filter((t) => box(t).left < fwdBox.left && box(t).right > fwdBox.left).map((t) => t.textContent.trim()),
        reachesPlus: fwdBox.right > box(plus).left,
        sliverPx: strip.filter(Boolean).length,
      };
    });
    console.log(JSON.stringify({ dark, ...r }));
    if (!r.scrolls) failures.push(`dark=${dark}: no scroll cue`);
    if (r.cutByChevron.length) failures.push(`dark=${dark}: the chevron cuts the tab ${r.cutByChevron.join(", ")}`);
    if (r.reachesPlus) failures.push(`dark=${dark}: chevron reaches the + button`);
    if (r.sliverPx) failures.push(`dark=${dark}: ${r.sliverPx}px of the tab bar show between the chevron and the + button`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
