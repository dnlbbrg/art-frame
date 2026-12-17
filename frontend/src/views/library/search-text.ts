import type { Album, FrameEntry, ImageEntry } from "../../api/contract";
import { foldText } from "./logic";

/**
 * The folded text the search looks in, like the backend's `search_text`: shown title, description, tags, album names,
 * credit line and the names of the frames the picture came from.
 * shortcut: the file name words and the day of an untitled picture are not read, as the panel has neither
 * (the file name stays on the backend, the day depends on the server's time zone), upgrade when a hidden hit is reported.
 */
export function searchText(image: ImageEntry, albums: readonly Album[], frames: readonly FrameEntry[]): string {
  return foldText(
    [
      image.title || "Bild ohne Titel\nUntitled image",
      image.description ?? "",
      ...image.tags,
      ...albums.filter((a) => image.albums.includes(a.id)).map((a) => a.name),
      image.credit ? `Foto: ${image.credit.name} auf ${image.credit.site}\nPhoto: ${image.credit.name} on ${image.credit.site}` : "",
      ...image.origins.map((o) => frames.find((f) => f.info.device_id === o.device_id)?.info.name ?? ""),
    ].join("\n"),
  );
}

/** True when every word of the search is somewhere in the picture's text: the rule that decides what the list shows. */
export function searchHit(image: ImageEntry, query: string, albums: readonly Album[], frames: readonly FrameEntry[]): boolean {
  const text = searchText(image, albums, frames);
  return foldText(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
}
