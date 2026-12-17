/**
 * Gate "library-grid".
 *
 *   19. text outside its surface: every text element of the library lies inside its nearest ancestor with an opaque
 *       background or clipping overflow (the selection bar once ended before "In den Papierkorb").
 *   20. off its picture: chips (the crop hint among them), actions and checks lie inside their picture.
 *   21. overlays stack (the "…" once sat on the lock): no two overlays of one tile
 *       (the check, the send action, the menu, the chips, the lock) share a pixel.
 *
 * Without a page (command line) it judges the source: no red ink, no wash and no grey box next to a picture, no crop
 * meaning carried by hover alone (the old fit chip). With a page it walks the live DOM.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEEP_ALL } from "../gate-dom.mjs";

const files = (ctx) => ["lib-grid-styles.ts", "lib-grid-styles-part2.ts"].map((name) => join(ctx?.srcDir ?? new URL("../../src", import.meta.url).pathname, "views/library", name));

/** Source of the grid. Exported for the unit test. */
export function checkSource(ctx) {
  const fails = [];
  const css = files(ctx)
    .flatMap((file) => [...readFileSync(file, "utf8").matchAll(/css`([\s\S]*?)`;/g)].map((m) => m[1]))
    .join("\n");
  if (/--af-accent|--af-selected-wash|--af-danger-wash/.test(css.replace(/\/\*[\s\S]*?\*\//g, ""))) fails.push("lib-grid: red or a wash next to a picture");
  if (/\.fit\b|\.fitwin\b/.test(css)) fails.push("lib-grid: a crop hint that only hover shows (say it in words on the tile)");
  if (/\.cell(\.selected)? \{[^}]*background/.test(css)) fails.push("lib-grid: a cell paints a box behind its picture");
  return fails;
}

/** In the page: findings as strings. */
export const inPage = `() => {
  ${DEEP_ALL}
  const out = [];
  const parentOf = (n) => n.parentElement ?? (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
  const opaque = (s) => { const m = s.backgroundColor.match(/rgba?\\(([^)]+)\\)/); if (!m) return false; const p = m[1].split(",").map(Number); return p.length < 4 || p[3] > 0.95; };
  const inside = (r, b) => r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1;
  const all = deepAll(document);
  const lib = (el) => { for (let n = el; n; n = parentOf(n)) if (n.localName === "af-view-library") return true; return false; };
  for (const el of all) {
    if (!lib(el) || !el.isConnected) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let surface = null;
    for (let n = parentOf(el); n; n = parentOf(n)) {
      const s = getComputedStyle(n);
      if (opaque(s) || /(hidden|clip|auto|scroll)/.test(s.overflowX) || n.classList?.contains("selbar")) { surface = n; break; }
    }
    if (!surface) continue;
    const b = surface.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    // a name cut by an ellipsis is text wider than its box: the words are not readable, so it counts as outside
    if (r.right > b.right + 1 || r.left < b.left - 1) out.push("text outside its surface: " + el.localName + (el.className ? "." + String(el.className).split(" ")[0] : "") + ' "' + el.textContent.trim().slice(0, 30) + '"');
  }
  const grid = all.find((el) => el.localName === "lib-grid");
  const root = grid?.shadowRoot;
  if (root) {
    for (const pic of root.querySelectorAll(".pic")) {
      const b = pic.getBoundingClientRect();
      if (!b.width) continue;
      for (const part of pic.querySelectorAll(".chip, .actions, .actions af-icon-button")) {
        const r = part.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(part).opacity === "0") continue;
        if (!inside(r, b)) out.push("off its picture: " + part.localName + "." + (part.className || "").toString().split(" ")[0]);
      }
      const name = (el) => el.localName + (el.className ? "." + String(el.className).trim().split(" ").join(".") : "");
      const shown = (el) => { const s = getComputedStyle(el); return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0; };
      const check = pic.querySelector("af-thumb")?.shadowRoot?.querySelector(".check");
      const parts = [...pic.querySelectorAll(".chip, .actions > *, .foot af-tooltip, .job-actions > *"), ...(check ? [check] : [])]
        .filter((el) => !el.closest("af-tooltip") || el.localName === "af-tooltip")
        .filter(shown)
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter((p) => p.r.width && p.r.height);
      for (let i = 0; i < parts.length; i += 1)
        for (let j = i + 1; j < parts.length; j += 1) {
          const a = parts[i].r;
          const c = parts[j].r;
          if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push("overlays share a corner: " + name(parts[i].el) + " and " + name(parts[j].el));
        }
    }
  }
  return out;
}`;

export default {
  name: "library-grid",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    fails.push(...(await page.evaluate(`(${inPage})()`)));
    return fails;
  },
};
