#!/usr/bin/env node
/**
 * Lab: the wall's place tabs at 390 px on the mixed fixture (more places than fit). Asserts with real layout:
 *   - the bar scrolls (fwd chevron on, fade on the scroller),
 *   - a tab that ends under the fwd chevron fades out before it, so no letter is cut, and the chevron does not reach the pinned "+" button,
 *   - nothing of the scroller is hit-testable between the chevron and the "+" (no sliver of the next tab).
 * And the wall's edit row at 1280 px on the default fixture (the coverage states of the edit mode), asserting that:
 *   - the buttons stand on the same x whether no save status, "Gespeichert" or a failed save shows,
 *   - the four wall tabs are whole in those states (no chevron over a name, nothing to scroll),
 *   - the fifth wall, made new and the active one, is inside the visible strip, not scrolled out of it,
 *   - a failed save puts its retry in the hint band.
 * Exits 1 on any failure.
 *
 *   LAB_BUNDLE=<built bundle> node lab/tabs-clip.mjs [--port 5194]
 */
import { chromium } from "playwright";
import { startServer, stateFileEntries } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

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
      const deep = (root) => {
        for (const el of root.querySelectorAll("*")) {
          all.push(el);
          if (el.shadowRoot) deep(el.shadowRoot);
        }
      };
      deep(document);
      const host = all.find((e) => e.tagName === "AF-WALL-TABS");
      const sr = host.shadowRoot.querySelector("af-segmented-nav").shadowRoot; // the tabs are the shared nav inside the wall adapter
      const box = (e) => e.getBoundingClientRect();
      const fwd = sr.querySelector(".chev.fwd");
      const plus = all.find((e) => e.classList?.contains("add-place"));
      const deepAt = (x, y) => {
        let el = document.elementFromPoint(x, y);
        while (el?.shadowRoot) {
          const n = el.shadowRoot.elementFromPoint(x, y);
          if (!n || n === el) break;
          el = n;
        }
        return el;
      };
      const inTabs = (el) => {
        for (let n = el; n; n = n.parentNode || n.host) if (n === host) return true;
        return false;
      };
      /** Does the strip's mask reach transparent at x? Its last stop is `transparent calc(100% - Npx)` or `transparent`. */
      const fadedBy = (strip, x) => {
        const stop = /(?:rgba\(0, 0, 0, 0\)|transparent)(?: calc\(100% - ([\d.]+)px\))?\)$/.exec(getComputedStyle(strip).maskImage);
        return !!stop && box(strip).right - Number(stop[1] ?? 0) <= x + 0.5;
      };
      const y = box(host).top + box(host).height / 2;
      const strip = [];
      for (let x = box(fwd).right + 0.5; x < box(plus).left - 1; x += 1) strip.push(inTabs(deepAt(x, y)));
      const fwdBox = box(fwd);
      return {
        scrolls: fwd.classList.contains("on") && /fade-end/.test(sr.querySelector(".fade-x").className),
        // a tab that starts left of the chevron and ends under it is cut by it (one that starts under it is just off screen)
        // unless the strip has faded out where the chevron starts
        cutByChevron: fadedBy(sr.querySelector(".fade-x"), fwdBox.left)
          ? []
          : [...sr.querySelectorAll(".tab")].filter((t) => box(t).left < fwdBox.left && box(t).right > fwdBox.left).map((t) => t.textContent.trim()),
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
  const edits = await stateFileEntries("wall-coverage");
  const editRow = () => {
    const all = [];
    const deep = (root) => {
      for (const el of root.querySelectorAll("*")) {
        all.push(el);
        if (el.shadowRoot) deep(el.shadowRoot);
      }
    };
    deep(document);
    const box = (e) => e.getBoundingClientRect();
    const sr = all.find((e) => e.tagName === "AF-WALL-TABS").shadowRoot.querySelector("af-segmented-nav").shadowRoot;
    const strip = box(sr.querySelector("nav"));
    const selected = box(sr.querySelector('[aria-selected="true"]'));
    const group = all.find((e) => e.classList?.contains("edit-tools")).querySelector("af-tool-group");
    return {
      groupLeft: Math.round(box(group).left),
      chevron: sr.querySelector(".chev.on") !== null,
      selectedInside: selected.left >= strip.left - 1 && selected.right <= strip.right + 1,
      retryInHint: all.some((e) => e.classList?.contains("stage-hint") && e.querySelector("af-button")),
    };
  };
  for (const dark of [0, 1]) {
    const lefts = {};
    for (const name of ["coverage-wall-edit-add", "coverage-wall-edit-saved", "coverage-wall-edit-save-error", "coverage-wall-plain-new-edit"]) {
      const entry = edits.find((e) => e.name === name);
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", locale: "de-DE" });
      await page.goto(stateUrl(port, { fixture: entry.fixture, route: entry.route, dark: !!dark, lang: "de" }), { waitUntil: "networkidle" });
      await page.waitForTimeout(900);
      await entry.act(page, { name: "w1280", width: 1280, height: 800 });
      const r = await page.evaluate(editRow);
      console.log(JSON.stringify({ dark, name, ...r }));
      if (name === "coverage-wall-plain-new-edit") {
        if (!r.selectedInside) failures.push(`dark=${dark}: the new wall's tab is scrolled out of the strip in edit mode`);
      } else {
        lefts[name] = r.groupLeft;
        if (r.chevron) failures.push(`dark=${dark}: ${name}: the tab strip scrolls (a chevron shows) at 1280 px`);
        if (name.endsWith("save-error") && !r.retryInHint) failures.push(`dark=${dark}: a failed save shows no retry in the hint band`);
      }
      await page.close();
    }
    if (new Set(Object.values(lefts)).size > 1) failures.push(`dark=${dark}: the edit buttons move with the save status ${JSON.stringify(lefts)}`);
  }
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
