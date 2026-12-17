import { t } from "../i18n";
import type { Store } from "./store";
import { uploadErrorText } from "./upload-errors";

/** Files uploaded at the same time. */
const UPLOAD_PARALLEL = 3;

/** Albums that are views, not places to put a picture into. */
const VIEW_ALBUMS = ["all", "imports", "trash", "image"];

/** Upload `files` a few at a time (into `album` when it is a real album) and toast the outcome once. */
export async function uploadFiles(store: Store, files: File[], album: string | undefined): Promise<void> {
  if (!files.length) return;
  const albumId = album && !VIEW_ALBUMS.includes(album) ? album : null;
  let done = 0;
  let failure = "";
  const queue = [...files];
  const worker = async (): Promise<void> => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      try {
        await store.actions.upload(file, { albumId });
        done += 1;
      } catch (err) {
        failure = uploadErrorText(err);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(UPLOAD_PARALLEL, files.length) }, worker));
  if (done) store.toast(t("toast.uploaded", { n: done }), { tone: "green" });
  if (failure) store.toast(t("toast.uploadFailed", { reason: failure }), { tone: "red" });
}
