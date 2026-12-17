import type { ImageEntry } from "../../api/contract";

/**
 * The entry of every selected picture, so a selection that outlives the page or search it was made on still
 * resolves: the store drops a search's pictures when another search loads. `fresh` finds a picture in what is loaded
 * now; one that is not there keeps the entry it had, and one that left the selection is dropped.
 */
export function keepEntries(prev: ReadonlyMap<string, ImageEntry>, ids: ReadonlySet<string>, fresh: (id: string) => ImageEntry | undefined): Map<string, ImageEntry> {
  const next = new Map<string, ImageEntry>();
  for (const id of ids) {
    const entry = fresh(id) ?? prev.get(id);
    if (entry) next.set(id, entry);
  }
  return next;
}
