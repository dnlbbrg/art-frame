/**
 * Roving focus for a group of choices (a radiogroup of tiles or rows, a tablist): one stop in the tab order, the
 * arrow keys move between the items. Shared by `af-thumb`, `af-list-item` and `af-segmented-nav`.
 */

/**
 * The index an arrow, Home or End key moves to, wrapping at both ends, or -1 when the key is none of these.
 * `horizontal` leaves Up and Down alone (a tablist), `all` takes the four arrows (a radiogroup).
 */
export function rovingNext(key: string, index: number, count: number, keys: "all" | "horizontal" = "all"): number {
  if (count < 1) return -1;
  const forward = key === "ArrowRight" || (keys === "all" && key === "ArrowDown");
  const back = key === "ArrowLeft" || (keys === "all" && key === "ArrowUp");
  if (forward) return (index + 1) % count;
  if (back) return (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}

/**
 * Which item of a radiogroup is the tab stop: the chosen one, or the first enabled one while nothing is chosen.
 * Returns one flag per item; at most one is true.
 */
export function radioStops(items: readonly { selected: boolean; disabled: boolean }[]): boolean[] {
  const at = items.findIndex((i) => i.selected && !i.disabled);
  const stop = at >= 0 ? at : items.findIndex((i) => !i.disabled);
  return items.map((_, i) => i === stop);
}
