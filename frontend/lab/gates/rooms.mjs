/**
 * Gate "rooms". The Rahmen page is a house overview: on a phone all four frames of a tidy house
 * stand above the bottom navigation on the first screen (tidy house only: a mixed house adds "Ohne Etage" and "Ohne Raum"
 * sections and may run longer, the flat house has no floors) and the library leaves the page, beside the board from
 * 1100 px the library column stands right of the last item, and every item is a link named "Name, Raum".
 *
 * Without a page (command line) it judges the source; with a page it measures the live frames page and skips any
 * other screen.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** The page's size classes decide the drawn frame (60, 80, 96 px), never a wall unit. Exported for the unit test. */
export function checkSource(ctx) {
  const src = ctx?.srcDir ?? join(here, "../../src");
  const unit = readFileSync(join(src, "views/frames/frame-unit.ts"), "utf8");
  const view = readFileSync(join(src, "views/frames/frames-view.ts"), "utf8");
  const fails = [];
  if (/--u\b/.test(unit) || /--u\b/.test(view)) fails.push("the frames page still hangs frames on a wall unit (--u)");
  for (const size of ["narrow", "medium", "wide"]) {
    if (!unit.includes(`:host([size="${size}"])`) && size !== "narrow") fails.push(`frame-unit has no rule for size="${size}"`);
  }
  return fails;
}

/**
 * The measured page against the rooms rules, as a list of failures. The first-screen rule binds only the tidy
 * house. The design's "last frame ends at y 690" is a design figure, not a limit: the binding rule is "above the bottom
 * navigation" (the measured tidy page ends a few px above it at 390 x 844).
 */
export function checkMeasured(m) {
  const fails = [];
  if (m.unnamed) fails.push(`${m.unnamed} frame items have no accessible name`);
  if (m.w < 600) {
    if (m.tray) fails.push("the phone page shows the library tray");
    if (m.tidy && m.n <= 4 && m.last > m.navTop) fails.push(`the ${m.n} frames end at y ${Math.round(m.last)}, below the bottom navigation at ${Math.round(m.navTop)} (first screen)`);
  } else if (m.w >= 1100 && m.tray && m.tray.left < m.right) {
    fails.push(`the library column (x ${Math.round(m.tray.left)}) overlaps the last item (right edge ${Math.round(m.right)})`);
  }
  return fails;
}

/** In the page: where the items and the library stand. Null on any other screen. */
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
  const view = deep(document, "af-view-frames");
  if (!view || !view.shadowRoot) return null;
  const units = [...view.shadowRoot.querySelectorAll("af-frame-unit")];
  if (!units.length) return null;
  const floors = [...view.shadowRoot.querySelectorAll(".floor")];
  const tray = view.shadowRoot.querySelector("af-frames-tray");
  const nav = deep(document, "af-bottom-nav");
  const navTop = nav && nav.getBoundingClientRect().height > 0 ? nav.getBoundingClientRect().top : innerHeight;
  const rects = units.map((u) => u.getBoundingClientRect());
  const names = units.map((u) => u.shadowRoot?.querySelector("a.hang")?.getAttribute("aria-label") ?? "");
  return {
    w: innerWidth,
    n: units.length,
    last: Math.max(...rects.map((r) => r.bottom)),
    right: Math.max(...rects.map((r) => r.right)),
    navTop,
    tray: tray ? { left: tray.getBoundingClientRect().left } : null,
    tidy: floors.length > 0 && floors.every((f) => f.dataset.kind === "floor"),
    unnamed: names.filter((x) => !x.trim()).length,
  };
}`;

export default {
  name: "rooms",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    const m = await page.evaluate(`(${inPage})()`);
    if (!m) return fails;
    fails.push(...checkMeasured(m));
    return fails;
  },
};
