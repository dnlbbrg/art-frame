import type { ParsedRoute, RouteId } from "../nav";
import type { Store } from "../data/store";

/**
 * One entry per route. Each section has an entry with its own element and a
 * lazy import (one chunk per screen, gzip budget in quality/budgets.json). The shell creates the element, sets
 * `route` (ParsedRoute) and `basePath` on it and cross-fades between views.
 *
 * Views must: read data through `new StoreController(this)`, render their own `<af-page-header>`,
 * and never declare tokens. `bleed` removes the content column padding (full-bleed screens).
 */
export interface ViewDef {
  tag: string;
  load: () => Promise<unknown>;
  titleKey: string;
  bleed?: boolean;
  /**
   * The narrow toolbar title of a page that names itself (a frame detail: the frame's name), from
   * the store's data. The outlet hands it over at commit, so the toolbar names the page in the click's
   * frame; the view publishes the same title once it is built (views/mobile/chrome.ts).
   */
  pageTitle?: (route: ParsedRoute, store: Store) => string | undefined;
}

const placeholder = (titleKey: string, bleed = false): ViewDef => ({
  tag: "af-view-placeholder",
  load: () => import("./placeholder-view"),
  titleKey,
  bleed,
});

export const VIEWS: Record<RouteId, ViewDef> = {
  wall: { tag: "af-view-wall", load: () => import("./wall/wall-view"), titleKey: "nav.wall", bleed: true },
  frames: {
    tag: "af-view-frames",
    load: () => import("./frames/frames-view"),
    titleKey: "nav.frames",
    bleed: true,
    pageTitle: (route, store) => (route.params[0] ? store.frame(route.params[0])?.info.name : undefined),
  },
  library: { tag: "af-view-library", load: () => import("./library/library-view"), titleKey: "nav.library", bleed: true },
  schedules: { tag: "af-view-schedules", load: () => import("./schedules/schedules-view"), titleKey: "nav.schedules" },
  activity: { tag: "af-view-activity", load: () => import("./frames/activity-view"), titleKey: "nav.activity" },
  settings: { tag: "af-view-settings", load: () => import("./schedules/settings-view"), titleKey: "nav.settings" },
  // The first run: opens once after setup, again from Settings.
  onboarding: { tag: "af-view-onboarding", load: () => import("./onboarding/onboarding-view"), titleKey: "nav.onboarding" },
  // The component gallery: every base component in every state. Mock mode and `?kit` only.
  kit: { tag: "af-kit-view", load: () => import("./kit-view"), titleKey: "brand" },
};
