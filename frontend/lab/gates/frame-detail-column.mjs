/**
 * Gate "frame-detail-column". On a narrow frame detail (one column) the meta above the picture is two compact blocks, the
 * status line (state, last poll, battery) and the one line summary, the rest of the description stands under the picture, the picture starts in the
 * upper half of the first screen and the switcher strip starts at the left edge. Without a page it judges the source;
 * with a page it measures the live frame detail and skips any other screen.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function checkSource(ctx) {
  const src = ctx?.srcDir ?? join(here, "../../src");
  // the page and its header styles (the switcher strip rule lives in the header styles)
  const css = ["frame-detail.ts", "frame-detail-header-styles.ts"].map((f) => readFileSync(join(src, "views/frames", f), "utf8")).join("\n");
  const fails = [];
  if (!/\.one \.switcher\s*\{[^}]*justify-content:\s*flex-start/.test(css)) fails.push("the one column switcher strip is not left aligned");
  if (!css.includes('class="about"') || !css.includes('class="below"')) fails.push("the one column header has no one line summary above and description under the picture");
  return fails;
}

/** The measured one column header as a list of failures. `m` comes from `inPage`. */
export function checkMeasured(m) {
  const fails = [];
  if (m.facts.some((top) => top !== m.facts[0])) fails.push(`the status line wraps (${m.facts.join(", ")}): the battery stands alone`);
  if (m.lines > 1) fails.push(`the summary takes ${m.lines} lines, one is the limit`);
  if (!m.belowStage) fails.push("the description does not stand under the picture");
  if (m.metaRows > 2) fails.push(`${m.metaRows} meta blocks stand above the picture`);
  if (m.frameTop > m.h * 0.5) fails.push(`the picture starts at y ${Math.round(m.frameTop)} of ${m.h}`);
  if (m.switcherGap !== null && m.switcherGap > 16) fails.push(`the switcher strip starts ${Math.round(m.switcherGap)} px right of the content edge`);
  return fails;
}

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
  const view = deep(document, "af-frame-detail");
  const root = view && view.shadowRoot;
  if (!root || !root.querySelector(".detail.one")) return null;
  const dev = root.querySelector(".dev");
  const about = root.querySelector(".about");
  const frame = root.querySelector(".stage af-frame");
  if (!dev || !about || !frame) return null;
  const facts = [...root.querySelectorAll(".facts .fact")].map((f) => Math.round(f.getBoundingClientRect().top));
  const lh = parseFloat(getComputedStyle(about).lineHeight);
  const strip = root.querySelector(".switcher");
  const edge = root.querySelector(".top").getBoundingClientRect().left + parseFloat(getComputedStyle(root.querySelector(".top")).paddingLeft);
  return {
    h: innerHeight,
    facts,
    lines: Math.round(about.getBoundingClientRect().height / lh),
    metaRows: [...dev.children].filter((c) => !c.matches("h1.sr-only") && c.getBoundingClientRect().height > 0).length,
    belowStage: !!root.querySelector(".stage ~ .below") && root.querySelector(".below").getBoundingClientRect().top >= frame.getBoundingClientRect().bottom,
    frameTop: frame.getBoundingClientRect().top,
    switcherGap: strip ? strip.querySelector(".mini").getBoundingClientRect().left - edge : null,
  };
}`;

export default {
  name: "frame-detail-column",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    const m = await page.evaluate(`(${inPage})()`);
    if (!m) return fails;
    fails.push(...checkMeasured(m));
    return fails;
  },
};
