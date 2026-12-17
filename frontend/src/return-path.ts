/**
 * The way back of a page that opens over another one. A link carries `from`, the panel relative address of the page
 * it was opened on, with that page's own query: a frame opened from a wall and a picture opened from that frame nest
 * (`/library/image/a?from=/frames/b?from=/wall/c`, encoded per level). `from` is typed by anyone who edits the
 * address, so it is read through `cleanFrom` only, and the panel's own prefix goes in front of it: it can never lead
 * out of the panel. Anything invalid counts as no `from`, and the page goes back where it always did. Pure, no DOM.
 */
import { parseRoute, type ParsedRoute } from "./nav";

const FROM = "from";
/** Longest `from` that is read, in characters. Two levels with Home Assistant's ids take about 120. */
export const MAX_FROM_LENGTH = 512;
/** Deepest nesting that is read: wall, frame, picture and one to spare. */
const MAX_FROM_DEPTH = 3;

type Address = Pick<ParsedRoute, "path" | "query">;

/** Whitespace, control characters and backslashes never stand in an address the panel writes. */
const isUnsafe = (c: string): boolean => c <= " " || c === "\\" || c === "#" || c === "\u007f";

/** `value` when it is an address of this panel, else null. */
export function cleanFrom(value: string | null | undefined, depth = 1): string | null {
  if (!value || value.length > MAX_FROM_LENGTH || depth > MAX_FROM_DEPTH || [...value].some(isUnsafe)) return null;
  const [path = "", ...queries] = value.split("?");
  if (!path.startsWith("/") || path.includes("//") || queries.length > 1) return null;
  const parts = path.slice(1).split("/");
  try {
    // an encoded slash, backslash or dot segment means something else to the next reader of the address
    if (parts.map(decodeURIComponent).some((p) => p === "." || p === ".." || /[/\\]/.test(p) || [...p].some((c) => c < " "))) return null;
  } catch {
    return null;
  }
  // an unknown section parses to the wall; the component kit is no page a user comes from
  const route = parseRoute(value);
  if (route.section !== parts[0] || route.section === "kit") return null;
  const nested = route.query[FROM];
  return nested === undefined || cleanFrom(nested, depth + 1) ? value : null;
}

/** The page `route` was opened from, or null. A page never names itself: going back would stay on it. */
export function fromOf(route: Address | null | undefined): string | null {
  const from = cleanFrom(route?.query[FROM]);
  return from && parseRoute(from).path !== route!.path ? from : null;
}

/** `href` with the page it is opened from; without one, or with an invalid one, `href` as it is. */
export function withFrom(href: string, from: string | null | undefined): string {
  const clean = cleanFrom(from);
  return clean ? `${href}${href.includes("?") ? "&" : "?"}${new URLSearchParams({ [FROM]: clean })}` : href;
}

/** The panel relative address of `route` as the `from` of a link on it: its path and its own way back. */
export const hereOf = (route: Address): string => withFrom(route.path, fromOf(route));

/** Where `route` goes back to: the page it was opened from, else `fallback` (an address with the panel's prefix). */
export function returnHref(base: string, route: Address | null | undefined, fallback: string): string {
  const from = fromOf(route);
  return from ? `${base}${from}` : fallback;
}

/** Two addresses with the panel's prefix name the same page: the same path and the same query in any order. */
export function samePage(base: string, a: string, b: string): boolean {
  const key = (href: string): string | null => {
    if (href !== base && !href.startsWith(`${base}/`) && !href.startsWith(`${base}?`)) return null;
    const route = parseRoute(href.slice(base.length).replace(/^(?=\?|$)/, "/wall"));
    return JSON.stringify([route.path, Object.entries(route.query).sort(([x], [y]) => (x < y ? -1 : 1))]);
  };
  const one = key(a);
  return one !== null && one === key(b);
}
