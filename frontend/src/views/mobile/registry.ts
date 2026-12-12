/**
 * The narrow (mobile) layout of every screen. The shell asks `mobileView` for the section when
 * its own size is `narrow`; sections without an entry keep their desktop view. Each entry is its
 * own lazy chunk (gzip budget 45 KB per screen). Every section has none: its own view owns narrow
 * and wide (one implementation per screen), so the next change and the budget read the same everywhere.
 */
import type { RouteId } from "../../nav";
import type { ViewDef } from "../registry";

export const MOBILE_VIEWS: Partial<Record<RouteId, ViewDef>> = {
};

export function mobileView(section: RouteId): ViewDef | undefined {
  return MOBILE_VIEWS[section];
}
