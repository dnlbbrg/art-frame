import type { AfSheet } from "./af-sheet";
import { deepActiveElement } from "../styles/focus";
import { within } from "./sheet-focus";

/** Every open sheet, in opening order: the last one is on top. */
export const openSheets: AfSheet[] = [];

/** Keys a sheet has taken for itself, so a listener that runs after the sheet closed still sees them as taken. */
const taken = new WeakSet<KeyboardEvent>();

/** Whether the top sheet holds a key: a modal one always, a docked one only for keys from inside it (the page beside it keeps its own). */
function holds(e: KeyboardEvent): boolean {
  const top = openSheets.at(-1);
  return !!top && (!top.isDocked || within(top, e.composedPath()[0] as Node));
}

/**
 * A page or viewer listener asks this first: an open dialog or sheet owns the keys (Escape, the arrows, Ctrl+A), so
 * the picture or selection behind it stays as it is.
 */
export function sheetHoldsKey(e: KeyboardEvent): boolean {
  return taken.has(e) || holds(e);
}

/** The sheet an Escape closes: the topmost one when it holds the key, never one underneath. It marks the key as taken. */
export function claimEscape(e: KeyboardEvent): AfSheet | null {
  const top = openSheets.at(-1);
  if (e.key !== "Escape" || e.defaultPrevented || !top || !holds(e)) return null;
  taken.add(e);
  return top;
}

/** One Escape for all sheets: it closes the topmost one, never one underneath. */
export function onWindowKey(e: KeyboardEvent): void {
  claimEscape(e)?.requestClose();
}

/** Whether the focus sits inside an open sheet other than `self`: a sheet that opened while `self` slid out keeps it. */
export function focusInOtherSheet(self: AfSheet): boolean {
  const active = deepActiveElement();
  return !!active && openSheets.some((s) => s !== self && within(s, active));
}
