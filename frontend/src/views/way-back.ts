import type { Store } from "../data/store";
import { t } from "../i18n";
import { SECTIONS, parseRoute, type ParsedRoute } from "../nav";
import { fromOf, returnHref } from "../return-path";
import { resolvePlaceId } from "./wall/model";

/** Where a page goes back to: the address, the name of the page there and the words of a control that leads to it. */
export interface WayBack {
  href: string;
  name: string;
  label: string;
}

/** The name the user knows a page by: the frame, the wall, else its section. */
function pageName(store: Store, address: string): string {
  const { section, params } = parseRoute(address);
  if (section === "frames" && params[0] && store.frame(params[0])) return store.frameName(params[0]);
  const place = section === "wall" ? store.place(resolvePlaceId(store.state.places, params[0])) : undefined;
  return place?.name ?? t(SECTIONS.find((s) => s.id === section)?.labelKey ?? `nav.${section}`);
}

/** The way back of `route`: to the page its address names (return-path.ts), else `usual`. */
export function wayBack(store: Store, base: string, route: ParsedRoute | undefined, usual: WayBack): WayBack {
  const from = fromOf(route);
  if (!from) return usual;
  const name = pageName(store, from);
  return { href: returnHref(base, route, usual.href), name, label: t("nav.backTo", { name }) };
}
