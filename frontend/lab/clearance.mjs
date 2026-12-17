#!/usr/bin/env node
/**
 * Lab: boxes that must stay clear of each other, asserted with real layout (lab/states/clearance.mjs holds the states).
 * Exits 1 on any failure.
 *   - frame detail with the settings docked: the labelled buttons of the control bar do not touch;
 *   - wall phone edit bar after a failed save (and saved, as the baseline): no two items overlap, every item stays inside
 *     the bar, Fertig keeps the right edge and the retry link is the topmost thing at its centre;
 *   - the toast of that failure covers no control of the edit bar;
 *   - the battery chart on the frame detail: its axis labels do not overlap (320 to 1280 px);
 *   - the wall's edit bar on a wall without a known width (768 to 1280 px): the tools stay clear of the tabs;
 *   - the wall's frame row heading is not cut and does not run under its button, and no bottom navigation label is cut
 *     (320, 360 and 390 px, German and English).
 *
 *   LAB_BUNDLE=<built bundle> node lab/clearance.mjs [--port 5195] [--out <dir>]  (--out also writes a picture per state)
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { shoot, startServer } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";
import states from "./states/clearance.mjs";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const port = Number(arg("port", 5195));
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });

/** Runs in the page: the boxes the assertions need, found through every shadow root. */
const measure = () => {
  const all = [];
  const deep = (root) => {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) deep(el.shadowRoot);
    }
  };
  deep(document);
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
  };
  const label = (el) => (el.getAttribute("label") || el.getAttribute("icon") || el.textContent || el.localName).trim().slice(0, 30);
  const topAt = (x, y) => {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  };
  const within = (el, host) => {
    for (let n = el; n; n = n.parentNode || n.host) if (n === host) return true;
    return false;
  };
  const control = all.find((el) => el.classList?.contains("control") && el.getAttribute("role") === "toolbar");
  const bar = all.find((el) => el.classList?.contains("edit-bar"));
  const retry = bar && [...bar.querySelectorAll(".save af-button")][0];
  const toast = all.find((el) => el.classList?.contains("toast"));
  let retryOnTop = null;
  if (retry) {
    const r = box(retry);
    retryOnTop = within(topAt(r.left + r.w / 2, r.top + r.h / 2), retry);
  }
  // the words of a heading reach past the right edge of its own box: the box was squeezed and the words run on under a neighbour
  const textOverflows = (el) =>
    [...el.childNodes]
      .filter((n) => n.nodeType === 3 && n.textContent.trim())
      .some((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return range.getBoundingClientRect().right > el.getBoundingClientRect().right + 1;
      });
  const places = all.find((el) => el.classList?.contains("places") && el.parentElement?.classList.contains("editing"));
  const editTools = all.find((el) => el.classList?.contains("edit-tools"));
  const head = all.find((el) => el.matches?.(".row-head h2"));
  const headButton = head && head.parentElement.querySelector("af-button");
  const cutLabels = all
    .filter((el) => el.classList?.contains("label") && el.getRootNode().host?.localName === "af-bottom-nav" && el.scrollWidth > el.clientWidth + 1)
    .map((el) => el.getAttribute("data-text"));
  const chartLabels = all.filter((el) => el.classList?.contains("xl") && el.getRootNode().host?.localName === "af-battery-chart").map((el) => ({ label: el.textContent.trim(), ...box(el) }));
  return {
    cutLabels,
    chartLabels,
    placesBox: places ? box(places) : null,
    toolItems: editTools ? [...editTools.children].map((el) => ({ label: label(el), ...box(el) })).filter((b) => b.w > 0 && b.h > 0) : null,
    head: head ? { ...box(head), text: head.textContent.trim(), cut: textOverflows(head) } : null,
    headButton: headButton ? box(headButton) : null,
    controlButtons: control ? [...control.children].filter((el) => el.localName === "af-button").map((el) => ({ label: label(el), ...box(el) })) : null,
    barItems: bar ? [...bar.children].map((el) => ({ label: label(el), ...box(el) })).filter((b) => b.w > 0 && b.h > 0) : null,
    barBox: bar ? box(bar) : null,
    barPadEnd: bar ? parseFloat(getComputedStyle(bar).paddingInlineEnd) : 0,
    retryOnTop,
    toast: toast ? box(toast) : null,
    barControls: bar ? [...bar.querySelectorAll("af-button, af-icon-button")].map((el) => ({ label: label(el), ...box(el) })).filter((b) => b.w > 0 && b.h > 0) : null,
  };
};

const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

/** The failures of one measured state at one width. */
export function judge(name, width, m) {
  const fails = [];
  const at = `${name} at ${width}`;
  if (name.startsWith("frame-detail-settings-docked")) {
    const b = m.controlButtons;
    if (!b || b.length < 2) fails.push(`${at}: the control bar has no two labelled buttons`);
    else
      for (let i = 1; i < b.length; i += 1)
        if (b[i].left - b[i - 1].right < 4) fails.push(`${at}: "${b[i - 1].label}" and "${b[i].label}" are ${Math.round(b[i].left - b[i - 1].right)} px apart, 4 is the least`);
  } else if (name.startsWith("frame-battery-chart")) {
    if (m.chartLabels.length < 2) fails.push(`${at}: the battery chart shows no axis labels`);
    m.chartLabels.forEach((a, i) => {
      for (const b of m.chartLabels.slice(i + 1)) if (overlap(a, b)) fails.push(`${at}: the axis labels "${a.label}" and "${b.label}" overlap`);
    });
  } else if (name.startsWith("wall-edit-width")) {
    if (!m.placesBox || !m.toolItems?.length) fails.push(`${at}: edit mode shows no tabs or no tools`);
    else {
      const first = m.toolItems[0];
      if (first.left < m.placesBox.right - 1) fails.push(`${at}: the tools ("${first.label}") run over the tabs`);
      m.toolItems.forEach((a, i) => {
        for (const b of m.toolItems.slice(i + 1)) if (overlap(a, b)) fails.push(`${at}: "${a.label}" and "${b.label}" overlap in the tools`);
      });
    }
  } else if (name.startsWith("wall-frame-row")) {
    if (!m.head || !m.headButton) fails.push(`${at}: the frame row has no heading or no button`);
    else {
      if (m.head.cut) fails.push(`${at}: the heading "${m.head.text}" runs out of its box`);
      if (m.head.right > m.headButton.left - 1) fails.push(`${at}: the heading "${m.head.text}" runs under its button`);
    }
  } else {
    if (!m.barItems) return [`${at}: the edit bar is missing`];
    m.barItems.forEach((a, i) => {
      if (a.right > m.barBox.right + 1 || a.left < m.barBox.left - 1) fails.push(`${at}: "${a.label}" sticks out of the edit bar`);
      for (const b of m.barItems.slice(i + 1)) if (overlap(a, b)) fails.push(`${at}: "${a.label}" and "${b.label}" overlap in the edit bar`);
    });
    // the last item (Fertig) keeps the bar's right edge, saved or failed
    const last = m.barItems[m.barItems.length - 1];
    const edge = m.barBox.right - m.barPadEnd;
    if (Math.abs(last.right - edge) > 1) fails.push(`${at}: "${last.label}" ends ${Math.round(edge - last.right)} px short of the right edge of the edit bar`);
    if (m.retryOnTop === false) fails.push(`${at}: the retry link is covered`);
    if (m.retryOnTop === null && name.includes("failed")) fails.push(`${at}: the failed save shows no retry link`);
    if (name.includes("toast")) {
      if (!m.toast) fails.push(`${at}: no toast is up`);
      else for (const c of m.barControls) if (overlap(m.toast, c)) fails.push(`${at}: the toast covers "${c.label}" in the edit bar`);
    }
  }
  for (const word of m.cutLabels) fails.push(`${at}: the navigation label "${word}" is cut`);
  return fails;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const server = await startServer(port);
  let browser;
  const failures = [];
  try {
    browser = await chromium.launch();
    for (const entry of states) {
      for (const width of entry.widths) {
        const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, reducedMotion: "reduce", locale: "de-DE" });
        const page = await context.newPage();
        await page.goto(stateUrl(port, { fixture: entry.fixture, route: entry.route, lang: entry.lang }), { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(900);
        await entry.act(page, { width });
        const m = await page.evaluate(measure);
        if (out) await shoot(page, join(out, `${entry.name}-${width}.png`));
        const fails = judge(entry.name, width, m);
        console.log(`${fails.length ? "FAIL" : "ok  "} ${entry.name} at ${width}`);
        failures.push(...fails);
        await context.close();
      }
    }
  } finally {
    await browser?.close();
    server.close();
  }
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
}
