#!/usr/bin/env node
/**
 * Activity toolbar check: under the page header one calm line holds the search, the two labelled selects (Ergebnis,
 * Rahmen) and, only while a filter is active, the reset link. From WRAP_BELOW px it never wraps into a second row, with
 * the demo names and with long frame names; the toolbar aligns with the header text and the list, the gaps above and
 * below come from the spacing scale, the Ergebnis panel lists no option with a count of 0 and is keyboard operable. The
 * narrow layout (search and filter button, the registers in a sheet) stays. Judging (`judge`, `sourceFails`) is plain
 * functions the vitest suite also runs.
 *
 *   npm run build:lab && node lab/activity-header.mjs --port <free port> --out <dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
/** From this width the toolbar is one row; below it whole fields may wrap. */
export const WRAP_BELOW = 1024;
export const NARROW_BELOW = 600;
const TOL = 1;

/** The source: a flex wrapping toolbar, the search capped, the selects and the reset link components, no rule, no pill. */
export function sourceFails(src) {
  const out = [];
  if (/\.field\s*\+\s*\.field/.test(src)) out.push("a rule or indent between filter groups (.field + .field) is back");
  if (/<af-filter-register[^>]*variant=\$\{[^}]*inline/.test(src) || /variant="inline"/.test(src)) out.push("an inline register is back on the page");
  if (/radius-pill|border-radius:\s*999/.test(src)) out.push("a pill shape");
  const toolbar = src.match(/\n\s{6}\.toolbar\s*\{[^}]*\}/)?.[0] ?? "";
  if (!/flex-wrap:\s*wrap/.test(toolbar)) out.push("the toolbar does not wrap whole fields");
  const search = src.match(/\n\s{6}\.toolbar af-field\.search\s*\{[^}]*\}/)?.[0] ?? "";
  if (!/flex:\s*1 1/.test(search)) out.push("the search does not grow into the free space");
  if (!/max-width:/.test(search)) out.push("the search is not capped");
  if (/margin-left:\s*auto/.test(search)) out.push("the search is pushed right (margin-left: auto)");
  if (!/<af-filter-select/.test(src)) out.push("the selects are not af-filter-select");
  if (!/<af-button[^>]*variant="link"/.test(src)) out.push("the reset is not a link button");
  return out;
}

const r1 = (n) => Math.round(n * 10) / 10;
const near = (a, b, tol = TOL) => Math.abs(a - b) <= tol;

/** What the page measures (see `measure`). */
export function judge(m, width, long = false) {
  const out = [];
  if (m.overflow > 0) out.push(`the page overflows sideways by ${m.overflow} px`);
  if (m.clip && m.clip.inner < m.clip.needed) out.push(`the search placeholder is clipped (${r1(m.clip.inner)} px room, ${r1(m.clip.needed)} px needed)`);
  if (width < NARROW_BELOW) {
    if (m.selects.length) out.push("narrow: the selects show (the filters belong in the sheet)");
    if (!near(m.search.left, m.row.left) || m.search.right > m.buttonBox.left + TOL || m.buttonBox.right > m.row.right + 16)
      out.push(`narrow: the search runs ${r1(m.search.left)}..${r1(m.search.right)}, the row ${r1(m.row.left)}..${r1(m.row.right)} (filter button ${r1(m.buttonBox.left)}..${r1(m.buttonBox.right)})`);
    return out;
  }
  if (m.selects.length < 2) return [...out, "the Ergebnis and Rahmen selects are not both shown"];
  const tb = m.toolbar;
  if (!near(tb.left, m.row.left)) out.push(`the toolbar starts at ${r1(tb.left)}, the list at ${r1(m.row.left)}`);
  if (!near(tb.left, m.headerText.left)) out.push(`the toolbar starts at ${r1(tb.left)}, the header text at ${r1(m.headerText.left)}`);
  if (m.search.width < m.minSearch - TOL) out.push(`the search is ${r1(m.search.width)} px wide, ${r1(m.minSearch)} px needed`);
  if (m.search.width > m.maxSearch + TOL) out.push(`the search is ${r1(m.search.width)} px wide, capped at ${r1(m.maxSearch)} px`);
  for (const s of m.selects) {
    if (!s.title) out.push(`the ${s.label} select has no title with the full value`);
    if (!s.aria.startsWith(s.label)) out.push(`the ${s.label} select has no accessible name (${s.aria})`);
    if (s.height < m.fieldH - TOL) out.push(`the ${s.label} select is ${r1(s.height)} px high, the field height is ${r1(m.fieldH)} px`);
    if (!long && s.cut) out.push(`the ${s.label} select cuts a demo value`);
  }
  if (m.reset !== m.active) out.push(m.active ? "a filter is active but the reset link is missing" : "the reset link shows without an active filter");
  // one row from WRAP_BELOW: every item on one line (the vertical centres agree)
  const items = [m.search, ...m.selects, ...(m.resetBox ? [m.resetBox] : [])];
  const mids = items.map((b) => (b.top + b.bottom) / 2);
  if (width >= WRAP_BELOW && Math.max(...mids) - Math.min(...mids) > TOL + 2) out.push(`the toolbar wraps (centres ${mids.map(r1).join(", ")})`);
  if (items.some((b) => b.right > m.row.right + TOL)) out.push("a toolbar item leaves the right edge");
  if (!near(m.gapAbove, m.space.above)) out.push(`header to toolbar is ${r1(m.gapAbove)} px, the scale says ${r1(m.space.above)} px`);
  if (!Number.isNaN(m.gapBelow) && !near(m.gapBelow, m.space.below)) out.push(`toolbar to the first day heading is ${r1(m.gapBelow)} px, the scale says ${r1(m.space.below)} px`);
  return out;
}

/** Judges the open Ergebnis panel: checked current, no count of 0, counts right aligned, keyboard moves and Escape closes. */
export function judgePanel(p) {
  const out = [];
  if (!p.items.length) return ["the Ergebnis panel did not open"];
  if (p.items.filter((i) => i.checked).length !== 1) out.push("the panel does not have exactly one checked item");
  if (!p.items.find((i) => i.checked)?.label.startsWith(p.current)) out.push("the checked item is not the current value");
  if (p.items.some((i) => i.count === "0" && !i.checked)) out.push("an option with a count of 0 is listed");
  if (p.items.some((i) => i.count !== undefined && i.count !== "" && !i.countRight)) out.push("a count is not right aligned");
  if (!p.arrowMoved) out.push("ArrowDown does not move the focus");
  if (!p.escapeClosed) out.push("Escape does not close the panel");
  if (!p.focusBack) out.push("focus does not return to the select after Escape");
  return out;
}

/** Runs in the page: reads the view of the panel. */
export const measure = () => {
  const deep = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) deep(el.shadowRoot, acc);
    }
    return acc;
  };
  const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
  const view = all.find((e) => e.localName === "af-view-activity");
  const q = (sel) => view.shadowRoot.querySelector(sel);
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
  };
  const px = (token) => {
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;width:${token}`;
    view.shadowRoot.append(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return w;
  };
  const row = all.find((e) => e.localName === "af-activity-row");
  const input = q("af-field.search").shadowRoot.querySelector("input");
  const cs = getComputedStyle(input);
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = cs.font;
  const clip = { inner: input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), needed: ctx.measureText(input.placeholder).width };
  const header = all.find((e) => e.localName === "af-page-header");
  const h1 = header.shadowRoot.querySelector("h1");
  const toolbar = q(".toolbar");
  const tools = q(".tools");
  const day = view.shadowRoot.querySelector("h2.day");
  const filterBtn = q(".filter-btn");
  const reset = toolbar?.querySelector("af-button");
  const selects = toolbar
    ? [...toolbar.querySelectorAll("af-filter-select")].map((s) => {
        const b = s.shadowRoot.querySelector("button.box");
        const v = b.querySelector(".value");
        return { ...box(b), label: s.getAttribute("label"), title: b.title, aria: b.getAttribute("aria-label"), cut: v.scrollWidth > v.clientWidth, shown: v.textContent.trim() };
      })
    : [];
  const toolBox = toolbar ?? tools;
  return {
    selects,
    search: box(q("af-field.search")),
    minSearch: px("calc(var(--af-toolbar-field-w) * 0.75)"),
    maxSearch: px("calc(var(--af-toolbar-field-w) * 1.5)"),
    fieldH: px("var(--af-field-h)"),
    clip,
    toolbar: box(toolBox),
    headerText: box(h1),
    header: box(header),
    row: box(row ?? day ?? header),
    reset: !!reset,
    resetBox: reset ? box(reset) : null,
    active: false,
    gapAbove: toolBox.getBoundingClientRect().top - header.getBoundingClientRect().bottom,
    gapBelow: day ? day.getBoundingClientRect().top - toolBox.getBoundingClientRect().bottom : NaN,
    space: { above: px("var(--af-head-gap)"), below: px("var(--af-space-6)") },
    buttonBox: filterBtn ? box(filterBtn) : null,
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  };
};

const DEEP = `const deep = (root, acc = []) => { for (const el of root.querySelectorAll("*")) { acc.push(el); if (el.shadowRoot) deep(el.shadowRoot, acc); } return acc; };`;
const clickText = (page, text, tag = "BUTTON") =>
  page.evaluate(`(() => { ${DEEP}
    const b = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.tagName === ${JSON.stringify(tag)} && e.textContent.trim().startsWith(${JSON.stringify(text)}) && e.getClientRects().length > 0);
    b?.click(); return !!b; })()`);

/** Reads the open Ergebnis panel, drives it by keyboard (ArrowDown, then Escape) and returns what it saw. */
const panel = async (page, shot) => {
  const read = () =>
    page.evaluate(`(() => { ${DEEP}
      const menu = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "af-menu" && e.shadowRoot.querySelector(".pop"));
      const items = menu ? [...menu.shadowRoot.querySelectorAll(".item")] : [];
      return { items: items.map((i) => { const c = i.querySelector(".shortcut"); const l = i.querySelector(".label");
        return { label: l.textContent.trim(), checked: i.getAttribute("aria-checked") === "true", count: c ? c.textContent.trim() : undefined,
          countRight: c ? c.getBoundingClientRect().left > l.getBoundingClientRect().left : true }; }),
        focusedIndex: items.indexOf(menu?.shadowRoot.activeElement) };
    })()`);
  const first = await read();
  await page.screenshot({ path: shot, clip: { x: 0, y: 0, width: page.viewportSize().width, height: 560 } });
  await page.keyboard.press("ArrowDown");
  const second = await read();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const after = await read();
  const focusBack = await page.evaluate(`(() => { ${DEEP}
    const s = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "af-filter-select");
    return s.shadowRoot.activeElement?.classList.contains("box") ?? false; })()`);
  return { items: first.items, current: first.items.find((i) => i.checked)?.label ?? "", arrowMoved: second.focusedIndex !== first.focusedIndex, escapeClosed: after.items.length === 0, focusBack };
};

/** Activates "Fehlgeschlagen" and a frame, through the sheet when narrow. */
const activate = async (page, narrow, frame) => {
  if (narrow) {
    await page.evaluate(`(() => { ${DEEP}
      deep(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "af-icon-button" && e.getAttribute("icon") === "sliders")?.shadowRoot.querySelector("button")?.click(); })()`);
    await page.waitForTimeout(600);
    const ok = (await clickText(page, "Fehlgeschlagen")) && (await clickText(page, frame));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    return ok;
  }
  let ok = await clickText(page, "Ergebnis");
  await page.waitForTimeout(250);
  ok = (await clickText(page, "Fehlgeschlagen")) && ok;
  await page.waitForTimeout(250);
  ok = (await clickText(page, "Rahmen")) && ok;
  await page.waitForTimeout(250);
  ok = (await clickText(page, frame)) && ok;
  await page.waitForTimeout(300);
  return ok;
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import("playwright");
  const { startServer } = await import("./lab-common.mjs");
  const { stateUrl } = await import("./state-url.mjs");
  const arg = (n, d) => (process.argv.indexOf(`--${n}`) > 0 ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
  const port = Number(arg("port", 5292));
  const out = resolve(arg("out", join(here, "../.lab-out/activity-header")));
  mkdirSync(out, { recursive: true });
  const results = { source: sourceFails(readFileSync(join(here, "../src/views/frames/activity-view.ts"), "utf8")), runs: [], panel: null, failures: 0 };
  results.failures += results.source.length;
  const server = await startServer(port);
  let browser;
  try {
    browser = await chromium.launch();
    const runs = [
      ...[390, 768, 1024, 1440, 2560].map((width) => ({ width, fixture: "default", long: false, frame: "Bett" })),
      ...[390, 1024, 1280, 1440].map((width) => ({ width, fixture: "activityLongNames", long: true, frame: "Leseecke am Fenster" })),
    ];
    for (const { width, fixture, long, frame } of runs) {
      for (const dark of [false, true]) {
        for (const active of [false, true]) {
          const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 1000 }, reducedMotion: "reduce", locale: "de-DE" });
          try {
            await page.goto(stateUrl(port, { fixture, route: "activity", dark }), { waitUntil: "networkidle" });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(1200);
            const name = `activity${long ? "-long" : ""}-${width}-${dark ? "dark" : "light"}-${active ? "filtered" : "plain"}`;
            if (!active && !dark && !long && width === 1440 && width >= NARROW_BELOW) {
              // the open Ergebnis panel: screenshot, then keyboard
              await clickText(page, "Ergebnis");
              await page.waitForTimeout(400);
              results.panel = await panel(page, join(out, "activity-1440-light-panel-open.png"));
              const pf = judgePanel(results.panel);
              results.panel.fails = pf;
              results.failures += pf.length;
              console.log(`${pf.length ? "FAIL" : "ok  "} ergebnis panel${pf.length ? "\n  " + pf.join("\n  ") : ""}`);
              await page.mouse.move(width - 1, 0);
            }
            const activated = active ? await activate(page, width < NARROW_BELOW, frame) : true;
            await page.mouse.move(width - 1, 0);
            const m = await page.evaluate(`(${measure})()`);
            m.active = active;
            const fails = [...judge(m, width, long), ...(activated ? [] : ["could not activate the filters"])];
            const shot = join(out, `${name}.png`);
            await page.screenshot({ path: shot, clip: { x: 0, y: 0, width, height: 560 } });
            results.runs.push({ name, pass: fails.length === 0, fails, measured: m, screenshot: shot });
            results.failures += fails.length;
            console.log(`${fails.length ? "FAIL" : "ok  "} ${name}${fails.length ? "\n  " + fails.join("\n  ") : ""}`);
          } finally {
            await page.close();
          }
        }
      }
    }
  } finally {
    await browser?.close();
    server.close();
  }
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  process.exit(results.failures ? 1 : 0);
}
