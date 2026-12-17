/**
 * Picture titles in the library grids wrap to two lines. A title that needs more is shortened to
 * the whole words that fit, with an ellipsis after the last one: never "über de…" cut inside a
 * word, which is what a CSS line clamp does (only a single word wider than the line is cut). The box gets its height from CSS (max-height of two
 * lines, overflow hidden); this only picks the text.
 */
import { whenFontsLoad } from "../../styles/fonts";

const ELLIPSIS = "…";
const fitted = new WeakMap<HTMLElement, string>();
/** The roots that wait for a font to load to fit again. */
const waiting = new WeakSet<ParentNode>();

/** Whether the text in `el` fits its box. A word wider than the line does not wrap or grow the box (overflow-wrap: normal): it shows as scrollWidth. */
const fits = (el: HTMLElement): boolean => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;

interface Search {
  el: HTMLElement;
  lo: number;
  hi: number;
  text: (n: number) => string;
}

/**
 * Finds for every search the largest n in lo..hi whose text fits, by binary search. All searches
 * step together: a round writes every probe first and reads every result after, so it lays out
 * once however many titles there are (one write and read per title lays out once per title).
 */
function search(all: Search[]): void {
  for (let active = all.filter((s) => s.lo < s.hi); active.length; active = active.filter((s) => s.lo < s.hi)) {
    const mids = active.map((s) => Math.ceil((s.lo + s.hi) / 2));
    active.forEach((s, i) => (s.el.textContent = s.text(mids[i]!)));
    const ok = active.map((s) => fits(s.el));
    active.forEach((s, i) => (ok[i] ? (s.lo = mids[i]!) : (s.hi = mids[i]! - 1)));
  }
}

/** Fills each element with its title, or with the most leading words of it plus an ellipsis that fit its box. */
function fitAll(entries: [HTMLElement, string][]): void {
  entries.forEach(([el, full]) => (el.textContent = full));
  const long = entries.filter(([el]) => !fits(el));
  // the largest word count that fits with the ellipsis
  const byWords = long.map(([el, full]) => {
    const words = full.split(/\s+/).filter(Boolean);
    return { el, lo: 0, hi: words.length - 1, text: (n: number) => words.slice(0, n).join(" ") + ELLIPSIS, words };
  });
  search(byWords);
  const heads = byWords.map((s) => s.words.slice(0, Math.max(1, s.lo)).join(" "));
  byWords.forEach((s, i) => (s.el.textContent = heads[i] + ELLIPSIS));
  // a single word too long for the line is the one place a word is cut: its longest leading part plus the ellipsis
  const cut = byWords.map((s, i) => ({ el: s.el, lo: 0, hi: heads[i]!.length - 1, text: (n: number) => heads[i]!.slice(0, n) + ELLIPSIS, one: s.lo === 0 })).filter((s) => s.one && !fits(s.el));
  search(cut);
  cut.forEach((s) => (s.el.textContent = s.text(Math.max(1, s.lo))));
}

/** Fills `el` with `full`, or with the most leading words of it plus an ellipsis that fit the box. */
export function fitTitle(el: HTMLElement, full: string): void {
  fitAll([[el, full]]);
}

/**
 * Fits every `[data-title]` element under `roots` whose title or width changed since its last fit.
 * Widths are read first in one pass, so a grid of tiles lays out once before the per-title fits.
 */
function fitRoots(roots: ParentNode[], force: boolean): void {
  const els = roots.flatMap((root) => [...root.querySelectorAll<HTMLElement>("[data-title]")]);
  const keys = els.map((el) => `${el.dataset.title ?? ""}|${el.clientWidth}`);
  const stale = els.filter((el, i) => force || fitted.get(el) !== keys[i]);
  fitAll(stale.map((el) => [el, el.dataset.title ?? ""]));
  els.forEach((el, i) => fitted.set(el, keys[i]!));
  // the fit measured the fallback face when the UI face is still on its way
  for (const root of roots) if (!waiting.has(root) && whenFontsLoad(() => (waiting.delete(root), fitTitles(root, true)))) waiting.add(root);
}

/** Fits every `[data-title]` element under `root` whose title or width changed since its last fit. */
export function fitTitles(root: ParentNode, force = false): void {
  fitRoots([root], force);
}

const queued = new Set<ParentNode>();
let queuedFrame = 0;

/**
 * Fits `root` in the next frame together with every other root asked for until then. Twelve frame units that each fit
 * their own titles lay the page out twelve times (every fit writes text and then reads a width), together they lay it
 * out a handful of times, once per round of the search.
 */
export function fitTitlesInFrame(root: ParentNode): void {
  queued.add(root);
  queuedFrame ||= requestAnimationFrame(() => {
    queuedFrame = 0;
    const roots = [...queued].filter((r) => r.isConnected);
    queued.clear();
    fitRoots(roots, false);
  });
}

/** What a grid changes without touching any title or width: a choice, a hover, a focus, a drag box. */
const CHOICE_ONLY = new Set<PropertyKey>(["selected", "selecting", "sending", "hoverKey", "focusKey", "marquee", "highlight"]);

/**
 * Whether an update changed only things a fit does not depend on (a bare `requestUpdate` may be a width change: it fits). A fit reads the width of every title, which
 * lays the whole grid out: after a choice that is the slowest part of the click.
 */
export const changesNoTitle = (changed: ReadonlyMap<PropertyKey, unknown>): boolean => changed.size > 0 && [...changed.keys()].every((key) => CHOICE_ONLY.has(key));
