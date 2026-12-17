/**
 * The library's side of one entry per picture: a picture sent from the library stays one tile with a quiet mark of the
 * frames whose album holds it ("auf Sofa"), and the trash says why frame copies of library pictures lie in it.
 * Importing this module registers its copy in the shared dictionaries.
 */
import type { FrameEntry, ImageEntry } from "../../api/contract";
import { dictionaries, t } from "../../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "lib.trashDaysShort.one": ["{n} Tag", "{n} day"],
  "lib.trashDaysShort.other": ["{n} Tage", "{n} days"],
  "lib.chip.stored": ["auf {frame}", "on {frame}"],
  "lib.chip.storedHint": ["Liegt im Album von {list}", "In the album of {list}"],
  "lib.trash.noteCopies": [
    "Bilder im Papierkorb werden nach 30 Tagen endgültig gelöscht. Kopien von Rahmen bleiben hier, bis du sie selbst löschst.",
    "Images in the trash are deleted for good after 30 days. Copies from frames stay here until you delete them yourself.",
  ],
  "lib.confirm.copyTitle.one": ["Diese Kopie in den Papierkorb legen?", "Move this copy to the trash?"],
  "lib.confirm.copyTitle.other": ["{n} Kopien in den Papierkorb legen?", "Move {n} copies to the trash?"],
  "lib.confirm.copyText.one": [
    "Das ist die Kopie eines Bildes auf {frames}, die die Bibliothek aufbewahrt. Im Papierkorb bleibt sie erhalten und lässt sich wiederherstellen.",
    "This is the library's copy of a picture on {frames}. In the trash it is kept and can be restored.",
  ],
  "lib.confirm.copyText.other": [
    "Das sind Kopien von Bildern auf {frames}, die die Bibliothek aufbewahrt. Im Papierkorb bleiben sie erhalten und lassen sich wiederherstellen.",
    "These are the library's copies of pictures on {frames}. In the trash they are kept and can be restored.",
  ],
  "lib.confirm.copyAlso": ["Auch von {frames} löschen", "Delete from {frames} too"],
  "lib.confirm.copyLabel": ["In den Papierkorb", "Move to trash"],
  "lib.confirm.purgeCopyText.one": [
    "Das ist die Kopie eines Bildes vom Rahmen. Danach gibt es sie nicht mehr in der Bibliothek, auch nicht im Papierkorb. Das lässt sich nicht rückgängig machen.",
    "This is the copy of a picture from a frame. Afterwards it is gone from the library, also from the trash. This cannot be undone.",
  ],
  "lib.confirm.purgeCopyText.other": [
    "Darunter sind Kopien von Bildern vom Rahmen. Danach gibt es sie nicht mehr in der Bibliothek, auch nicht im Papierkorb. Das lässt sich nicht rückgängig machen.",
    "These include copies of pictures from a frame. Afterwards they are gone from the library, also from the trash. This cannot be undone.",
  ],
  "lib.confirm.emptyKeepsCopies": ["Kopien von Rahmen bleiben im Papierkorb. Sie lassen sich einzeln löschen.", "Copies from frames stay in the trash. You can delete them one by one."],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}

/** A tile chip: its text, a shorter one for a slim tile and, for the accessible name, what it means. */
export interface TileChip {
  text: string;
  short?: string;
  hint?: string;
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
 * The trash's note. A protected frame copy lies in the trash after a merge into its library original or after its owner
 * moved it there; it is never deleted by age, so the note then says it stays until it is deleted by hand.
 */
export function trashNote(trashed: readonly ImageEntry[]): string {
  return t(trashed.some((i) => i.protected && i.source === "frame_import") ? "lib.trash.noteCopies" : "lib.trash.note");
}

/** A protected picture may be trashed when it is the library's copy of a frame picture; any other stays. */
export function trashable(image: ImageEntry): boolean {
  return !image.protected || image.source === "frame_import";
}

/** The copy of a frame picture that is protected: moving it away or deleting it asks first. */
export function isProtectedCopy(image: ImageEntry): boolean {
  return image.protected && image.source === "frame_import";
}
