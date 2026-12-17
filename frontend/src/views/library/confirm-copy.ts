/** The words of the confirmation dialog for what the user is about to destroy in the library. */
import type { ImageEntry } from "../../api/contract";
import type { Store } from "../../data/store";
import { t } from "../../i18n";
import { isProtectedCopy } from "./copies";
import { joinList } from "./logic";

export type Confirm = { kind: "purge"; ids: string[] } | { kind: "trashCopy"; ids: string[]; alsoFrames?: boolean } | { kind: "empty" } | { kind: "album"; id: string; name: string } | null;

/** Heading, text and button label of the question for `confirm`. */
export function confirmCopyOf(store: Store, confirm: Confirm, imagesOf: (ids: readonly string[]) => ImageEntry[]): { h: string; text: string; label: string } {
  if (confirm?.kind === "trashCopy") {
    const frames = new Set(imagesOf(confirm.ids).flatMap((i) => (i.origins ?? []).map((o) => o.device_id)));
    const n = confirm.ids.length;
    return {
      h: t("lib.confirm.copyTitle", { n }),
      text: t("lib.confirm.copyText", { n, frames: joinList([...frames].map((id) => store.frameName(id))) }),
      label: t("lib.confirm.copyLabel"),
    };
  }
  if (confirm?.kind === "purge") {
    const n = confirm.ids.length;
    const copies = imagesOf(confirm.ids).some(isProtectedCopy);
    return { h: t("lib.confirm.purgeTitle", { n }), text: t(copies ? "lib.confirm.purgeCopyText" : "lib.confirm.purgeText", { n }), label: t("lib.trash.purge") };
  }
  if (confirm?.kind === "empty") {
    const keeps = (store.library({ view: "trash" })?.images ?? []).some(isProtectedCopy);
    return { h: t("lib.confirm.emptyTitle"), text: t("lib.confirm.emptyText") + (keeps ? ` ${t("lib.confirm.emptyKeepsCopies")}` : ""), label: t("lib.trash.empty") };
  }
  return { h: t("lib.confirm.albumTitle", { name: confirm?.kind === "album" ? confirm.name : "" }), text: t("lib.confirm.albumText"), label: t("lib.rail.delete") };
}
