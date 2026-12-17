import type { Store } from "../../data/store";
import { t } from "../../i18n";
import { scopeHeader, type Scope } from "./logic";

/** The open scope in words: the album's or the frame's own name, or the part of the library. */
export function scopeName(scope: Scope, store: Store): string {
  if (scope.album) return store.album(scope.album)?.name ?? t("lib.rail.all");
  if (scope.view === "trash") return t("lib.rail.trash");
  if (scope.view === "imports" && scope.frame) return store.state.frames.find((f) => f.info.device_id === scope.frame)?.info.name ?? t("lib.rail.imports");
  if (scope.view === "imports") return t("lib.rail.imports");
  if (scope.source) return scope.source === "upload" ? t("lib.rail.uploaded") : t("lib.rail.mediaSources");
  return t("lib.rail.all");
}

/** The page's title: "Bibliothek" for the whole library, else the scope's name; a fill-in page names the album it fills. */
export function pageTitle(scope: Scope, searching: boolean, fill: string | null, store: Store): string {
  if (fill !== null) return t("lib.fill.title", { name: fill });
  return scopeHeader(scope, searching).title === "library" ? t("nav.library") : scopeName(scope, store);
}
