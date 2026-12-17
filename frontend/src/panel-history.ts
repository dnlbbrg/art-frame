/**
 * The browser history of the panel. Every entry the panel pushes remembers in its state where it was pushed from
 * (`afPrev`), so closing a layer can step back to that page instead of piling up a second entry for it. Only for a
 * panel that lives under its own address; the shell keeps the standalone harness out of here.
 */
import { samePage } from "./return-path";

/** A step back that has not arrived after this long is given up for a plain navigation. */
const STEP_TIMEOUT_MS = 1_000;

const here = (): string => location.pathname + location.search;

/** Write `href` as a new entry numbered `afSeq`, or over the one on screen, and tell Home Assistant's router. */
export function writeEntry(href: string, replace: boolean, afSeq: number): void {
  const state = (history.state ?? {}) as Record<string, unknown>;
  // an entry that changes its page keeps its place: its number and the page before it
  if (replace) history.replaceState({ afSeq, ...state }, "", href);
  else history.pushState({ ...state, afSeq, afPrev: here() }, "", href);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace } }));
}

/**
 * Step back when the entry before this one is `href`, an address of the panel at `base`. Null when it is not.
 * Resolves after the browser got there, false when it ended up on another page or never arrived.
 */
export function stepBackTo(base: string, href: string): Promise<boolean> | null {
  const before = (history.state as { afPrev?: unknown } | null)?.afPrev;
  if (typeof before !== "string" || !samePage(base, before, href)) return null;
  return new Promise((resolve) => {
    const arrived = (): void => {
      clearTimeout(timer);
      window.removeEventListener("popstate", arrived);
      resolve(samePage(base, here(), href));
    };
    const timer = setTimeout(arrived, STEP_TIMEOUT_MS);
    window.addEventListener("popstate", arrived);
    history.back();
  });
}

/** The number of the entries the panel stamped. It survives a reload (sessionStorage per tab), so direction holds. */
export class EntrySeq {
  private count = 0;

  next(): number {
    this.count += 1;
    try {
      globalThis.sessionStorage?.setItem("af-nav-seq", String(this.count));
    } catch {
      /* private mode: the in-memory counter still orders this session */
    }
    return this.count;
  }

  /** Pick the counter up where the tab left it. The number of the entry on screen (stamped when it has none), null outside the panel. */
  seed(base: string): number | null {
    let stored: number;
    try {
      stored = Number(globalThis.sessionStorage?.getItem("af-nav-seq")) || 0;
    } catch {
      stored = 0;
    }
    const current = Number(globalThis.history?.state?.afSeq) || 0;
    this.count = Math.max(stored, current);
    if (!globalThis.location?.pathname.startsWith(base)) return null;
    if (current) return current;
    const afSeq = this.next();
    try {
      globalThis.history?.replaceState({ ...(globalThis.history.state ?? {}), afSeq }, "");
    } catch {
      /* history not writable (sandbox): directions fall back to the nav order */
    }
    return afSeq;
  }
}
