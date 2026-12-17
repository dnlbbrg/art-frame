/**
 * What the library list does when pages fail or must all be there: a source, a format or a sort other than newest works
 * on the loaded pictures only, so the list asks for the rest by itself, and a page that fails says so with a retry.
 */
import { html, type TemplateResult } from "lit";
import "../../components/af-empty";
import type { LibraryCache, LibraryQuery, Store } from "../../data/store";
import { t } from "../../i18n";
import type { SortId } from "./logic";
import "./load-strings";

/** The page size while the list fills itself: the largest page the backend serves. */
export const FILL_LIMIT = 200;

/** True when the list on screen only shows right with every page loaded. */
export function needsEveryPage(source: string | null | undefined, format: string, sort: SortId): boolean {
  return !!source || format !== "all" || sort !== "newest";
}

/** True while pages are still to come that the list needs: it shows loading, not an empty state. A failure ends it. */
export function isFilling(cache: LibraryCache | undefined, every: boolean): boolean {
  return every && !!cache && !cache.done && !cache.error;
}

/** Ask for the next page when the list needs every page. A failed page stops it until a person retries. */
export function fillNext(store: Store, q: LibraryQuery, every: boolean): void {
  const cache = store.library(q);
  if (isFilling(cache, every) && !cache!.loading) void store.loadLibrary(q, true, FILL_LIMIT);
}

/** The line under the pictures (or in their place) when a page did not load. */
export function retryRow(headline: string, retry: () => void): TemplateResult {
  return html`<af-inline-error class="state" headline=${headline} message=${t("lib.errorText")} @af-retry=${retry}></af-inline-error>`;
}
