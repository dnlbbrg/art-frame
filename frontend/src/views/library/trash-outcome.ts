/**
 * What a trash action tells the user: the pictures the backend really moved, and, in a sentence of their own, the ones
 * it kept (a picture a delivery still needs stays where it is). Importing this module registers its copy.
 */
import type { ImageEntry } from "../../api/contract";
import { dictionaries, t } from "../../i18n";
import type { Store } from "../../data/store";

const STRINGS: Record<string, [de: string, en: string]> = {
  "lib.trash.busy.one": ["„{title}“ wird gerade für einen Rahmen gebraucht und bleibt in der Bibliothek.", "“{title}” is in use for a frame right now and stays in the library."],
  "lib.trash.busy.other": ["{n}\u00a0Bilder werden gerade für einen Rahmen gebraucht und bleiben in der Bibliothek.", "{n} images are in use for a frame right now and stay in the library."],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}

/**
 * Toast what a trash call did. `asked` are the pictures sent to the trash (without the protected ones that were never
 * asked), `trashed` is what the backend answered, `skipped` counts protected ones left out before asking. The undo
 * covers only the pictures that moved, and there is none when nothing did.
 */
export function reportTrashed(store: Store, asked: readonly ImageEntry[], trashed: readonly string[], skipped: number, undo: (ids: string[]) => void): void {
  const moved = asked.filter((i) => trashed.includes(i.id)).map((i) => i.id);
  const kept = asked.filter((i) => !trashed.includes(i.id));
  if (moved.length) {
    const text = skipped ? t("lib.trash.movedSkipped", { n: moved.length, skipped }) : t("lib.trash.moved", { n: moved.length });
    store.toast(text, { tone: "neutral", action: { label: t("action.undo"), run: () => undo(moved) } });
  }
  if (kept.length) store.toast(t("lib.trash.busy", { n: kept.length, title: kept[0]!.title || t("common.untitled") }), { tone: "yellow" });
}
