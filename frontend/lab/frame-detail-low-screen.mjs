#!/usr/bin/env node
/**
 * Lab: the frame detail on a low screen (a phone on its side), measured with real layout at a fixed viewport height.
 * serve-and-shoot grows the viewport to the page, so it cannot see this tier. Exits 1 on any failure:
 *   - the page is two columns from 700 px (picture and control bar left, way back, switcher and facts right);
 *   - the whole drawn frame and the whole control bar are inside the viewport and not under the app bar or the job dock;
 *   - every button of the bar stands inside the bar, the bar starts on the frame's left edge and ends before the facts column;
 *   - "Steht auf dem Kopf?" stands over its action, whose box starts on the text's left edge;
 *   - the frame is at least 90 px tall and nothing scrolls sideways;
 *   - on a tall screen of the same width nothing changes (one column).
 *
 *   LAB_BUNDLE=<built bundle> node lab/frame-detail-low-screen.mjs [--port 5251] [--out <dir>]  (--out also writes a picture per state)
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const port = Number(arg("port", 5251));
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });

/** The viewports: phones on their side, a short desktop window, and the same width tall (one column). */
export const VIEWPORTS = [
  { name: "phone-landscape", width: 844, height: 390, low: true },
  { name: "phone-landscape-large", width: 932, height: 430, low: true },
  { name: "phone-landscape-small", width: 740, height: 360, low: true },
  { name: "short-window", width: 1280, height: 420, low: true },
  { name: "tablet-portrait", width: 844, height: 900, low: false },
];
const FRAMES = [
  { name: "portrait-frame", id: "AA0000000001" },
  { name: "landscape-frame", id: "AA0000000002" },
];

/** In the page: the boxes the rules need, through every shadow root. */
export const measure = () => {
  const find = (root, sel) => {
    const hit = root.querySelector(sel);
    if (hit) return hit;
    for (const el of root.querySelectorAll("*")) {
      const inner = el.shadowRoot && find(el.shadowRoot, sel);
      if (inner) return inner;
    }
    return null;
  };
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
  };
  const view = find(document, "af-frame-detail");
  const root = view?.shadowRoot;
  const frame = root?.querySelector(".stage af-frame");
  const bar = root?.querySelector(".control");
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
  const flipText = root?.querySelector(".flip span");
  const flipBox = root?.querySelector(".flip-btn");
  const centre = (r) => [r.left + r.w / 2, r.top + r.h / 2];
  const frameBox = rect(frame);
  const barBox = rect(bar);
  return {
    two: !!root?.querySelector(".detail.wide"),
    low: !!root?.querySelector(".detail.low"),
    backInSide: !!root?.querySelector(".side .back"),
    backInStage: !!root?.querySelector(".stage-col .back"),
    stripInSide: !!root?.querySelector(".side .switcher"),
    frame: frameBox,
    bar: barBox,
    barKids: bar ? [...bar.children].map((el) => ({ name: el.localName + (el.className ? `.${el.className}` : ""), ...rect(el) })) : [],
    sideLeft: rect(root?.querySelector(".side"))?.left ?? 0,
    flipText: rect(flipText),
    flipBox: rect(flipBox),
    barInStage: !!bar && !!root.querySelector(".stage-col")?.contains(bar),
    frameOnTop: !!frameBox && within(topAt(...centre(frameBox)), frame),
    barOnTop: !!barBox && within(topAt(...centre(barBox)), bar),
    viewport: { w: innerWidth, h: innerHeight },
    scrollsSideways: document.documentElement.scrollWidth > innerWidth + 1,
  };
};

/** The failures of one measured state. */
export function judge(at, low, m) {
  const fails = [];
  if (!m.frame || !m.bar) return [`${at}: the frame or its control bar is missing`];
  if (!low) {
    if (m.low || m.two) fails.push(`${at}: a tall screen below 900 px is not one column`);
    return fails;
  }
  if (!m.low || !m.two) fails.push(`${at}: the low screen is not the two column page`);
  if (!m.backInSide || m.backInStage) fails.push(`${at}: the way back does not stand in the facts column`);
  if (!m.stripInSide) fails.push(`${at}: the switcher is not in the facts column`);
  if (!m.barInStage) fails.push(`${at}: the control bar is not under the picture`);
  for (const kid of m.barKids) {
    if (kid.left < m.bar.left - 1 || kid.right > m.bar.right + 1)
      fails.push(`${at}: ${kid.name} (x ${Math.round(kid.left)} to ${Math.round(kid.right)}) sticks out of the control bar (x ${Math.round(m.bar.left)} to ${Math.round(m.bar.right)})`);
  }
  if (Math.abs(m.bar.left - m.frame.left) > 1.5) fails.push(`${at}: the control bar starts at x ${Math.round(m.bar.left)}, the frame at ${Math.round(m.frame.left)}`);
  if (m.bar.right > m.sideLeft + 1) fails.push(`${at}: the control bar ends at x ${Math.round(m.bar.right)}, past the facts column at ${Math.round(m.sideLeft)}`);
  if (m.flipText && m.flipBox) {
    if (m.flipBox.top < m.flipText.bottom - 1) fails.push(`${at}: the flip action does not stand under its question`);
    if (Math.abs(m.flipBox.left - m.flipText.left) > 1.5) fails.push(`${at}: the flip action starts at x ${Math.round(m.flipBox.left)}, its question at ${Math.round(m.flipText.left)}`);
  }
  if (m.frame.h < 90) fails.push(`${at}: the frame is ${Math.round(m.frame.h)} px tall, 90 is the least`);
  if (m.frame.top < 0 || m.frame.bottom > m.viewport.h + 1) fails.push(`${at}: the frame (y ${Math.round(m.frame.top)} to ${Math.round(m.frame.bottom)}) leaves the ${m.viewport.h} px screen`);
  if (m.bar.top < 0 || m.bar.bottom > m.viewport.h + 1) fails.push(`${at}: the control bar (y ${Math.round(m.bar.top)} to ${Math.round(m.bar.bottom)}) leaves the ${m.viewport.h} px screen`);
  if (m.frame.bottom > m.bar.top + 1) fails.push(`${at}: the frame runs under the control bar`);
  if (!m.frameOnTop) fails.push(`${at}: the frame is covered by something`);
  if (!m.barOnTop) fails.push(`${at}: the control bar is covered by something`);
  if (m.scrollsSideways) fails.push(`${at}: the page scrolls sideways`);
  return fails;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const server = await startServer(port);
  let browser;
  const failures = [];
  try {
    browser = await chromium.launch();
    for (const theme of ["light", "dark"]) {
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE" });
        for (const frame of FRAMES) {
          const page = await context.newPage();
          await page.goto(stateUrl(port, { fixture: "default", route: `frames/${frame.id}`, dark: theme === "dark" }), { waitUntil: "networkidle" });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(1200);
          const at = `${vp.name} ${vp.width}x${vp.height} ${frame.name} ${theme}`;
          const m = await page.evaluate(measure);
          const fails = judge(at, vp.low, m);
          if (out) await page.screenshot({ path: join(out, `frame-detail-${vp.name}-${frame.name}-${theme}.png`) });
          console.log(`${fails.length ? "FAIL" : "ok  "} ${at} (frame ${Math.round(m.frame?.w ?? 0)}x${Math.round(m.frame?.h ?? 0)})`);
          failures.push(...fails);
          await page.close();
        }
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
