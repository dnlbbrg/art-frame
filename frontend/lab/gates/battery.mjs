/**
 * Gate "battery". The "Akkus" section of the Rahmen page and the battery block of the frame
 * detail: no row or caption leaves its box, the axis labels never sit on top of each other, no row has a fill behind
 * it, a cautious end under a week carries the warning square, and the chart of a forecast with a number is drawn.
 *
 *   node lab/gates/battery.mjs --prove     every measured rule proved once on a clean and a broken snapshot
 *
 * Without a page (command line through look-gate) it judges the source; with a page it measures the open screen and
 * skips any other.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const FILES = ["battery.ts", "battery-overview.ts", "battery-chart.ts"];

/** Source rules: [id, test on the concatenated source that must hold, a source that breaks it]. */
const SOURCE_RULES = [
  ["no hand-rolled button", (s) => !/<button\b/.test(s), "<button>x</button>"],
  ["no raw pixel size", (s) => !/\b\d+px\b/.test(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@(container|media)[^{]*\{/g, "")), "gap: 12px;"],
  ["no raw colour", (s) => !/#[0-9a-f]{3,8}\b/i.test(s), "color: #fff;"],
  ["no dash punctuation in prose", (s) => !/frames\.bat\.[^\n]*["`][^"`\n]*[—–][^"`\n]*["`]/.test(s), 'frames.bat.a": "Ruhe – Zeit"'],
  ["the sleep wording comes from the sleep section", (s) => /schedules\/sleep-logic/.test(s), "import x from './x'"],
];

export function checkSource(ctx) {
  const src = ctx?.srcDir ?? join(here, "../../src");
  const source = FILES.map((f) => readFileSync(join(src, "views/frames", f), "utf8")).join("\n");
  return SOURCE_RULES.filter(([, ok]) => !ok(source)).map(([id]) => `battery: ${id}`);
}

/**
 * The measured screen against the rules. `overview` is null when the section is not on the screen, `detail` null when
 * the battery block is not.
 */
export function checkMeasured(m) {
  const fails = [];
  const o = m.overview;
  if (o) {
    if (o.rows === 0) fails.push("the Akkus section has no row");
    if (o.overflow.length) fails.push(`rows leave the section: ${o.overflow.slice(0, 3).join(", ")}`);
    if (o.clipped.length) fails.push(`captions are cut: ${o.clipped.slice(0, 3).join(", ")}`);
    if (o.axisOverlap) fails.push("the axis labels sit on top of each other");
    if (o.filled.length) fails.push(`rows have a fill behind them: ${o.filled.slice(0, 3).join(", ")}`);
    if (o.soonRows !== o.soonSquares) fails.push(`${o.soonRows} rows under a week but ${o.soonSquares} warning squares`);
    if (o.scrollsSideways) fails.push("the page scrolls sideways");
  }
  const d = m.detail;
  if (d) {
    if (d.hasNumber && !d.chartDrawn) fails.push("a forecast with a number has no chart");
    if (!d.hasNumber && d.chartDrawn) fails.push("a chart is drawn without a forecast number");
    if (d.chartOverflow) fails.push("the chart leaves its box");
    if (d.labelsOverlap) fails.push("the chart labels sit on top of each other");
    if (d.scrollsSideways) fails.push("the page scrolls sideways");
  }
  return fails;
}

/** In the page: what stands where. Null on any screen without the battery. */
export const inPage = `() => {
  const deep = (root, sel) => {
    const hit = root.querySelector(sel);
    if (hit) return hit;
    for (const el of root.querySelectorAll("*")) {
      const inner = el.shadowRoot && deep(el.shadowRoot, sel);
      if (inner) return inner;
    }
    return null;
  };
  const overlap = (els) => {
    const rects = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    return rects.some((a, i) => rects.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  };
  const sideways = document.documentElement.scrollWidth > innerWidth + 1;
  const out = { overview: null, detail: null };
  const section = deep(document, "af-battery-overview");
  if (section && section.shadowRoot && section.shadowRoot.querySelector("section")) {
    const root = section.shadowRoot;
    const box = root.querySelector("section").getBoundingClientRect();
    const rows = [...root.querySelectorAll("af-list-item")];
    const name = (r) => (r.querySelector(".nm")?.textContent ?? "").trim();
    out.overview = {
      rows: rows.length,
      // a row hangs by the row inset (its hover layer reaches past the section), so its content is measured, not its box
      overflow: rows
        .filter((r) => {
          const ink = (r.querySelector(".row, .axis") || r).getBoundingClientRect();
          return ink.right > box.right + 1 || ink.left < box.left - 1 || r.scrollWidth > r.clientWidth + 1;
        })
        .map(name),
      clipped: rows.filter((r) => { const c = r.querySelector(".cap"); return c && c.scrollWidth > c.clientWidth + 1; }).map(name),
      axisOverlap: overlap([...root.querySelectorAll(".axis .ax")]),
      filled: rows.filter((r) => { const bg = getComputedStyle((r.shadowRoot && r.shadowRoot.querySelector(".row")) || r).backgroundColor; return bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent"; }).map(name),
      soonRows: rows.filter((r) => r.querySelector(".cap.soon")).length,
      soonSquares: rows.filter((r) => r.querySelector(".cap.soon .sq")).length,
      scrollsSideways: sideways,
    };
  }
  const block = deep(document, ".battery .bat-head") ? deep(document, ".battery") : null;
  if (block) {
    const chart = block.querySelector("af-battery-chart");
    const root = chart && chart.shadowRoot;
    const drawn = !!(root && root.querySelector("svg"));
    const holder = root && root.querySelector(".chart");
    const labels = root ? [...root.querySelectorAll(".xl, .mk")] : [];
    const box = holder ? holder.getBoundingClientRect() : null;
    out.detail = {
      hasNumber: !!block.dataset.number,
      chartDrawn: drawn,
      chartOverflow: !!(box && box.right > innerWidth + 1),
      labelsOverlap: overlap(labels),
      scrollsSideways: sideways,
    };
  }
  return out.overview || out.detail ? out : null;
}`;

/** A clean measurement, and for every rule the change that breaks it (`--prove`). */
export const CLEAN = {
  overview: { rows: 4, overflow: [], clipped: [], axisOverlap: false, filled: [], soonRows: 1, soonSquares: 1, scrollsSideways: false },
  detail: { hasNumber: true, chartDrawn: true, chartOverflow: false, labelsOverlap: false, scrollsSideways: false },
};
export const BROKEN = {
  "a row leaves the section": { overview: { ...CLEAN.overview, overflow: ["Flur"] } },
  "a caption is cut": { overview: { ...CLEAN.overview, clipped: ["Flur"] } },
  "axis labels overlap": { overview: { ...CLEAN.overview, axisOverlap: true } },
  "a row has a fill": { overview: { ...CLEAN.overview, filled: ["Flur"] } },
  "a frame under a week has no warning square": { overview: { ...CLEAN.overview, soonSquares: 0 } },
  "the chart is missing": { detail: { ...CLEAN.detail, chartDrawn: false } },
  "the chart labels overlap": { detail: { ...CLEAN.detail, labelsOverlap: true } },
};

export function prove() {
  const problems = [];
  if (checkMeasured(CLEAN).length) problems.push(`clean snapshot fails: ${checkMeasured(CLEAN).join("; ")}`);
  for (const [id, patch] of Object.entries(BROKEN)) {
    if (!checkMeasured({ ...CLEAN, ...patch }).length) problems.push(`broken snapshot passes: ${id}`);
  }
  for (const [id, , broken] of SOURCE_RULES) {
    const rule = SOURCE_RULES.find((r) => r[0] === id);
    if (rule[1](broken)) problems.push(`source rule does not catch its break: ${id}`);
  }
  return problems;
}

export default {
  name: "battery",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    const m = await page.evaluate(`(${inPage})()`);
    if (m) fails.push(...checkMeasured(m));
    return fails;
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes("--prove")) {
  const problems = prove();
  console.log(problems.length ? problems.join("\n") : "battery gate: every rule proved");
  process.exit(problems.length ? 1 : 0);
}
