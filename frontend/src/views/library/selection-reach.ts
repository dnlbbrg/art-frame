import { idRange } from "./logic";

/** The chosen pictures plus every picture from the anchor to `id`, both included (Shift+click, Shift+Space). */
export function reached(selected: ReadonlySet<string>, ids: readonly string[], anchor: string, id: string): Set<string> {
  return new Set([...selected, ...idRange(ids, anchor, id)]);
}
