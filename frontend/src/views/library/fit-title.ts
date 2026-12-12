/**
 * Picture titles in the library grids wrap to two lines. A title that needs more is shortened to
 * the whole words that fit, with an ellipsis after the last one: never "über de…" cut inside a
 * word, which is what a CSS line clamp does (only a single word wider than the line is cut). The box gets its height from CSS (max-height of two
 * lines, overflow hidden); this only picks the text.
 */

const ELLIPSIS = "…";
const fitted = new WeakMap<HTMLElement, string>();

/** Fills `el` with `full`, or with the most leading words of it plus an ellipsis that fit the box. */
export function fitTitle(el: HTMLElement, full: string): void {
  el.textContent = full;
  // a word wider than the line does not wrap or grow the box (overflow-wrap: normal): it shows as scrollWidth
  const fits = (): boolean => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
  if (fits()) return;
  const words = full.split(/\s+/).filter(Boolean);
  // binary search for the largest word count that fits with the ellipsis
  let lo = 0;
  let hi = words.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    el.textContent = words.slice(0, mid).join(" ") + ELLIPSIS;
    if (fits()) lo = mid;
    else hi = mid - 1;
  }
  const head = words.slice(0, Math.max(1, lo)).join(" ");
  el.textContent = head + ELLIPSIS;
  if (lo > 0 || fits()) return;
  // a single word too long for the line is the one place a word is cut: its longest leading part plus the ellipsis
  let a = 0;
  let b = head.length - 1;
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    el.textContent = head.slice(0, mid) + ELLIPSIS;
    if (fits()) a = mid;
    else b = mid - 1;
  }
  el.textContent = head.slice(0, Math.max(1, a)) + ELLIPSIS;
}

/**
 * Fits every `[data-title]` element under `root` whose title or width changed since its last fit.
 * Widths are read first in one pass, so a grid of tiles lays out once before the per-title fits.
 */
export function fitTitles(root: ParentNode, force = false): void {
  const els = [...root.querySelectorAll<HTMLElement>("[data-title]")];
  const keys = els.map((el) => `${el.dataset.title ?? ""}|${el.clientWidth}`);
  els.forEach((el, i) => {
    const key = keys[i]!;
    if (!force && fitted.get(el) === key) return;
    fitTitle(el, el.dataset.title ?? "");
    fitted.set(el, key);
  });
}
