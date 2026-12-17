/** Pure helpers of the store (delivery ordering, place naming, dismissed ids), split from store.ts. */
import { FINAL_PHASES, type AppConnectionState, type DeliveryEntry, type DeliveryPhase, type LiveEvent, type Place } from "../api/contract";
import { currentLanguage, t, type Params } from "../i18n";
import { ApiError } from "./transport";

const DISMISS_KEY = "artframe_studio.dismissed";
export const DISMISS_MAX = 100;

/** Rank of a phase on its way to a final state (backing up and making room sit before uploading). */
const PHASE_RANK: Record<DeliveryPhase, number> = {
  queued: 0,
  preparing: 1,
  backing_up: 2,
  evicting: 3,
  uploading: 4,
  confirming: 5,
  shown: 6,
  replaced: 6,
  unconfirmed: 6,
  failed: 6,
  cancelled: 6,
  expired: 6,
};

function phaseRank(phase: DeliveryPhase): number {
  return PHASE_RANK[phase];
}

/**
 * Decide whether an incoming delivery update replaces the stored one. Older timestamps lose, a
 * final phase never reverts, and with equal timestamps the later phase wins.
 */
export function shouldApplyDelivery(existing: DeliveryEntry | undefined, incoming: DeliveryEntry): boolean {
  if (!existing) return true;
  if (FINAL_PHASES.has(existing.phase) && !FINAL_PHASES.has(incoming.phase)) return false;
  const a = Date.parse(existing.updated_at);
  const b = Date.parse(incoming.updated_at);
  if (b < a) return false;
  if (b === a) return phaseRank(incoming.phase) >= phaseRank(existing.phase);
  return true;
}

/**
 * The overview's name in each language ("Übersicht"). It is shown, never stored: the backend keeps
 * it empty and refuses a rename.
 */
export const DEFAULT_PLACE_NAMES = { de: "Übersicht", en: "Overview" } as const;

/** The overview carries no name of its own; it reads in the panel's language. */
export function localisePlace(place: Place): Place {
  if (!place.default_name) return place;
  return { ...place, name: currentLanguage() === "de" ? DEFAULT_PLACE_NAMES.de : DEFAULT_PLACE_NAMES.en };
}

/** True when a rename of `place` to `name` would change nothing worth sending (the overview is never renamed). */
export function renameIsNoop(place: Place, name: string): boolean {
  return name.trim() === place.name.trim();
}

export function ingestPlaces(places: Place[]): Place[] {
  return places.map(localisePlace).sort((a, b) => a.order - b.order);
}

/**
 * What an `app_auth` or `app_connection` event changes. One source: a lost login is `needs_login` whichever event
 * reports it, a restored one is `ok`.
 */
export function appConnectionPatch(event: Extract<LiveEvent, { type: "app_auth" | "app_connection" }>, current: AppConnectionState): { appAuthFailed: boolean; appConnection: AppConnectionState } {
  if (event.type === "app_connection") return { appConnection: event.state, appAuthFailed: event.state === "needs_login" };
  return { appAuthFailed: event.failed, appConnection: event.failed ? "needs_login" : current === "needs_login" ? "ok" : current };
}

export function loadDismissed(): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(DISMISS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveDismissed(ids: string[]): void {
  try {
    globalThis.localStorage?.setItem(DISMISS_KEY, JSON.stringify(ids.slice(-DISMISS_MAX)));
  } catch {
    /* private mode or full storage: dismissal only lasts for this session */
  }
}

export function sortDeliveries(list: DeliveryEntry[]): DeliveryEntry[] {
  return [...list].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || (a.id < b.id ? 1 : -1));
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * The sentence for an error in the panel's language: a backend error that names its exception key
 * (`translation_key`) reads `err.<key>` from the dictionary with the error's placeholders; anything
 * else falls back to errorMessage. `translate` is the dictionary lookup (`t`), passed in for tests.
 */
export function errorReason(err: unknown, translate: (key: string, params?: Params) => string = t): string {
  const key = err instanceof ApiError ? err.translation?.key : undefined;
  if (key) {
    const dictKey = `err.${key}`;
    const text = translate(dictKey, err instanceof ApiError ? err.translation?.placeholders : undefined);
    if (text !== dictKey) return text;
  }
  return errorMessage(err);
}
