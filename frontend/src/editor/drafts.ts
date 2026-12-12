/**
 * Local drafts of the Bildstudio: unsaved edits survive a reload or a
 * crash of the tab. One entry per image, written while the recipe differs from the saved one.
 */
import type { Recipe } from "./recipe";

// shortcut: localStorage instead of IndexedDB, synchronous and limited to a few MB; a recipe is about
// 1 kB, so this only matters once drafts carry more (history thumbnails); move to IndexedDB then.
const PREFIX = "artframe-studio:draft:";
/** Drafts older than this are dropped when the editor opens. */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 3600 * 1000;

/** One undo step as the draft keeps it (the editor's history entry). */
export interface DraftStep {
  rec: Recipe;
  label: string;
  tool: string;
  target: string;
  ctl?: string | undefined;
}

/** Undo steps a draft keeps. */
export const DRAFT_HISTORY = 50;

export interface Draft {
  rec: Recipe;
  /** Revision the draft was made on; restoring saves against it, so a newer stored revision ends in the conflict dialog. */
  baseRev: number;
  /** Epoch ms of the last change. */
  at: number;
  /** The last DRAFT_HISTORY undo steps and the current position in them. */
  hist?: DraftStep[];
  hi?: number;
}

/** The last DRAFT_HISTORY steps of a history around position `hi`, for a draft. */
export function historyTail<T>(hist: T[], hi: number): { hist: T[]; hi: number } {
  const start = Math.max(0, Math.min(hi, hist.length - DRAFT_HISTORY));
  return { hist: hist.slice(start, start + DRAFT_HISTORY), hi: hi - start };
}

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function writeDraft(imageId: string, draft: Draft): void {
  try {
    store()?.setItem(PREFIX + imageId, JSON.stringify(draft));
  } catch {
    // Full or blocked storage: the draft is a safety net, the editor keeps working without it.
  }
}

export function readDraft(imageId: string): Draft | null {
  try {
    const raw = store()?.getItem(PREFIX + imageId);
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    return d && d.rec && typeof d.at === "number" ? d : null;
  } catch {
    return null;
  }
}

export function clearDraft(imageId: string): void {
  try {
    store()?.removeItem(PREFIX + imageId);
  } catch {
    // nothing to clear
  }
}

/** Drop drafts older than DRAFT_MAX_AGE_MS. */
export function pruneDrafts(now = Date.now()): void {
  const s = store();
  if (!s) return;
  for (let i = s.length - 1; i >= 0; i--) {
    const key = s.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    const d = readDraft(key.slice(PREFIX.length));
    if (!d || now - d.at > DRAFT_MAX_AGE_MS) s.removeItem(key);
  }
}
