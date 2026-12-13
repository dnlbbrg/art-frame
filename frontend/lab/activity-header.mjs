#!/usr/bin/env node
/**
 * Activity filter header check: the filters (Ergebnis, Rahmen) and the search sit on one line at desktop widths, wrap
 * whole at tablet width (two lines at most, the search ending on the right edge), the page edges hold, and no rule
 * stands between the filter groups. No register is cut off. Runs with the demo frame names and with long names (activityLongNames). The judging (`judge`, `sourceFails`) is plain functions the vitest suite also runs.
 *
 *   npm run build:lab && node lab/activity-header.mjs --port <free port> --out <dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
/**
 * The content width from which the groups share one line. With the demo names the search joins them there too; with
 * long names (groups of 637 and 534 px) the search may wrap whole below them, judged by behaviour and not by a pixel
 * sum, so a font that sets a few pixels wider cannot flip the verdict.
 */
export const ONE_LINE_FROM = 1300;
export const NARROW_BELOW = 600;
const TOL = 1;

/** The source: no rule on a filter group, no stacking, no search pushed right (`margin-left: auto`) or tied to a container query. */
export function sourceFails(src) {
  const out = [];
  if (/\.field\s*\+\s*\.field/.test(src)) out.push("a rule or indent between filter groups (.field + .field) is back");
  if (/\.filters\s*\{[^}]*flex-direction:\s*column/.test(src)) out.push("the filters stack in a column");
  const search = src.match(/\n\s{6}\.search\s*\{[^}]*\}/)?.[0] ?? "";
  if (/margin-left:\s*auto/.test(search)) out.push("the search is pushed right (margin-left: auto) and strands when it wraps");
  if (/@container[^{]*\{\s*\.search/.test(src)) out.push("the search depends on a container query instead of growing into the free space");
  if (!search || !/flex:\s*1 1/.test(search)) out.push("the search does not grow into the free space of its line");
  return out;
}

/** What the page measures: rects of the groups, the search, the header and a row, and the groups' left borders. */
export function judge(m, width, long = false) {
  const out = [];
  const r1 = (n) => Math.round(n * 10) / 10;
  if (m.fieldBorders.some((b) => b > 0)) out.push(`a filter group has a left rule (${m.fieldBorders.join(", ")} px)`);
  if (m.overflow > 0) out.push(`the page overflows sideways by ${m.overflow} px`);
  if (m.clip && m.clip.inner < m.clip.needed) out.push(`the search placeholder is clipped (${r1(m.clip.inner)} px room, ${r1(m.clip.needed)} px needed)`);
  for (const r of m.registers ?? []) if (r.needed > r.shown + 0.01) out.push(`the ${r.label} register is cut off (${r1(r.shown)} px shown, ${r1(r.needed)} px of text)`);
  if (width < NARROW_BELOW) {
    if (m.fields.length) out.push("narrow: the inline filter groups show (they belong in the sheet)");
    if (Math.abs(m.search.left - m.row.left) > TOL || Math.abs(m.search.right - (m.row.right - m.button)) > TOL + 1)
      out.push(`narrow: the search runs ${r1(m.search.left)}..${r1(m.search.right)}, the row ${r1(m.row.left)}..${r1(m.row.right)} (filter button ${r1(m.button)} px)`);
    return out;
  }
  if (m.fields.length < 2) return [...out, "the Ergebnis and Rahmen groups are not both shown"];
  if (Math.abs(m.header.left - m.row.left) > TOL || Math.abs(m.header.right - m.row.right) > TOL)
    out.push(`the header runs ${r1(m.header.left)}..${r1(m.header.right)}, the rows ${r1(m.row.left)}..${r1(m.row.right)}`);
  if (Math.abs(m.fields[0].left - m.row.left) > TOL) out.push(`the first group starts at ${r1(m.fields[0].left)}, not on the left edge ${r1(m.row.left)}`);
  const tops = m.fields.map((f) => f.top);
  const sameLine = Math.max(...tops) - Math.min(...tops) <= TOL;
  const searchBeside = m.search.top < m.fields[0].bottom && m.search.bottom > m.fields[0].top;
  if (Math.abs(m.search.right - m.row.right) > TOL) out.push(`the search ends at ${r1(m.search.right)}, not on the right edge ${r1(m.row.right)}`);
  const alone = m.fields.every((f) => f.bottom <= m.search.top + TOL);
  if (alone && Math.abs(m.search.left - m.row.left) > TOL) out.push(`wrapped search starts at ${r1(m.search.left)}, not on the left edge ${r1(m.row.left)}`);
  if (m.row.width >= ONE_LINE_FROM) {
    if (!sameLine) out.push(`the groups are on different lines (tops ${tops.map(r1).join(", ")})`);
    // long names: beside the groups, or alone on the next line (the left-edge check above)
    if (!searchBeside && !(long && alone))
      out.push(`the search is not on the groups' line (search ${r1(m.search.top)}..${r1(m.search.bottom)}, groups ${r1(m.fields[0].top)}..${r1(m.fields[0].bottom)})`);
  } else {
    // two lines at most (three with long names)
    const lines = new Set([...m.fields.map((f) => Math.round(f.bottom / 4)), Math.round(m.search.bottom / 4)]).size;
    // long names: Rahmen (534 px) and the search (180 px) do not share a 720 px line, so three left-aligned lines are the clean wrap
    const maxLines = long ? 3 : 2;
    if (lines > maxLines) out.push(`the header has ${lines} lines, ${maxLines} at most`);
  }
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
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
  };
  const row = all.find((e) => e.localName === "af-activity-row");
  // the placeholder's text width (canvas, the input's own font) against the room the input leaves it
  const input = q("af-field.search").shadowRoot.querySelector("input");
  const cs = getComputedStyle(input);
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = cs.font;
  const clip = {
    inner: input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
    needed: ctx.measureText(input.placeholder).width,
  };
  // each inline register: the text it holds against the room it shows (a register narrower than its text hides the rest)
  const registers = [...view.shadowRoot.querySelectorAll(".field af-filter-register")].map((r) => {
    // sub-pixel: scrollWidth and clientWidth round, so a label cut by a fraction of a pixel would pass them
    const rail = r.shadowRoot.querySelector(".inline");
    const box = rail.getBoundingClientRect();
    const last = [...rail.querySelectorAll("button")].at(-1).getBoundingClientRect();
    return { label: r.getAttribute("label"), shown: box.width, needed: last.right + rail.scrollLeft - box.left, fits: rail.classList.contains("fits") };
  });
  const tools = q(".tools");
  const filterBtn = q(".filter-btn");
  return {
    fieldBorders: [...view.shadowRoot.querySelectorAll(".field")].map((f) => parseFloat(getComputedStyle(f).borderLeftWidth) || 0),
    fields: [...view.shadowRoot.querySelectorAll(".field")].map(box),
    search: box(q("af-field.search")),
    clip,
    registers,
    header: box(q(".filters") ?? tools),
    row: box(row),
    button: filterBtn ? filterBtn.getBoundingClientRect().width + 8 : 0,
    overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
  };
};

/** Activates "Fehlgeschlagen" and the second frame, through the sheet when narrow. */
const activate = async (page, narrow, frame) => {
  const click = (label) =>
    page.evaluate((text) => {
      const deep = (root, acc = []) => {
        for (const el of root.querySelectorAll("*")) {
          acc.push(el);
          if (el.shadowRoot) deep(el.shadowRoot, acc);
        }
        return acc;
      };
      const b = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => ["BUTTON"].includes(e.tagName) && e.textContent.trim().startsWith(text) && e.getClientRects().length > 0);
      b?.click();
      return !!b;
    }, label);
  if (narrow) {
    await page.evaluate(() => {
      const deep = (root, acc = []) => {
        for (const el of root.querySelectorAll("*")) {
          acc.push(el);
          if (el.shadowRoot) deep(el.shadowRoot, acc);
        }
        return acc;
      };
      deep(document.querySelector("artframe-studio-panel").shadowRoot)
        .find((e) => e.localName === "af-icon-button" && e.getAttribute("icon") === "sliders")
        ?.shadowRoot.querySelector("button")
        ?.click();
    });
    await page.waitForTimeout(600);
  }
  const ok = (await click("Fehlgeschlagen")) && (await click(frame));
  if (narrow) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
  }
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
  const results = { source: sourceFails(readFileSync(join(here, "../src/views/frames/activity-view.ts"), "utf8")), runs: [], failures: 0 };
  results.failures += results.source.length;
  const server = await startServer(port);
  let browser;
  try {
    browser = await chromium.launch();
    const runs = [
      ...[390, 768, 1440, 2560].map((width) => ({ width, fixture: "default", long: false, frame: "Bett" })),
      ...[390, 768, 1440, 1500, 2560].map((width) => ({ width, fixture: "activityLongNames", long: true, frame: "Leseecke am Fenster" })),
    ];
    for (const { width, fixture, long, frame } of runs) {
      for (const dark of [false, true]) {
        for (const active of [false, true]) {
          const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 1000 }, reducedMotion: "reduce", locale: "de-DE" });
          try {
            await page.goto(stateUrl(port, { fixture, route: "activity", dark }), { waitUntil: "networkidle" });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(1200);
            const activated = active ? await activate(page, width < NARROW_BELOW, frame) : true;
            await page.mouse.move(width - 1, 0);
            const m = await page.evaluate(`(${measure})()`);
            const fails = [...judge(m, width, long), ...(activated ? [] : ["could not activate the filters"])];
            const name = `activity${long ? "-long" : ""}-${width}-${dark ? "dark" : "light"}-${active ? "filtered" : "plain"}`;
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
