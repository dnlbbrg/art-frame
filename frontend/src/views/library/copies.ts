/**
 * The library's side of one entry per picture: a picture sent from the library stays one tile with a quiet mark of the
 * frames whose album holds it ("auf Sofa"), and the trash says why frame copies of library pictures lie in it.
 * Importing this module registers its copy in the shared dictionaries.
 */
import type { FrameEntry, ImageEntry } from "../../api/contract";
import { dictionaries, t } from "../../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "lib.chip.stored": ["auf {frame}", "on {frame}"],
  "lib.chip.storedHint": ["Liegt im Album von {list}", "In the album of {list}"],
  "lib.trash.noteCopies": [
    "Bilder im Papierkorb werden nach 30 Tagen endgültig gelöscht. Kopien von Rahmen liegen hier, weil ihr Bild schon in der Bibliothek ist.",
    "Images in the trash are deleted for good after 30 days. Copies from frames lie here because their image is already in the library.",
  ],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}

/**
 * The chip of a picture in the album of one or more frames ("auf Sofa +1"), null when it is in none. `name` writes a
 * frame for the hint (with its room), `list` joins those names.
 */
export function storedChip(image: ImageEntry, frames: readonly FrameEntry[], name: (f: FrameEntry) => string, list: (parts: string[]) => string): { text: string; hint: string } | null {
  const ids = new Set((image.origins ?? []).filter((o) => !o.removed_at).map((o) => o.device_id));
  const on = frames.filter((f) => ids.has(f.info.device_id));
  if (!on.length) return null;
  const more = on.length > 1 ? ` +${on.length - 1}` : "";
  return { text: t("lib.chip.stored", { frame: on[0]!.info.name }) + more, hint: t("lib.chip.storedHint", { list: list(on.map(name)) }) };
}

/**
 * The trash's note. A protected frame copy only reaches the trash when it merged into its library original (nobody can
 * trash a protected picture), so the note then says why it lies there.
 */
export function trashNote(trashed: readonly ImageEntry[]): string {
  return t(trashed.some((i) => i.protected && i.source === "frame_import") ? "lib.trash.noteCopies" : "lib.trash.note");
}
