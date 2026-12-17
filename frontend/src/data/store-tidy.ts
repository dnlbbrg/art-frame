/** The library tidy and the merge of two pictures as store actions (`library/tidy`, `library/merge`, `library/keep_apart`). */
import type { MergeResult, TidyStatus } from "../api/contract";
import type { Transport } from "./transport";

type TidyAction = "status" | "check" | "apply" | "stop";

/** Home Assistant's per-user frontend data key that holds the `finished_at` of the last finished tidy this user dismissed. */
export const TIDY_SEEN_KEY = "artframe_studio_tidy_seen";

/**
 * `tidy` asks the backend and keeps the answer as the store's status (the live event keeps it current after that).
 * A merge changes no state here: the library events the backend sends move the keeper and the trashed pictures.
 */
export function tidyActions(api: () => Transport, set: (status: TidyStatus) => void) {
  const tidy = async (action: TidyAction): Promise<TidyStatus> => {
    const status = await api().call("artframe_studio/library/tidy", { action });
    set(status);
    return status;
  };
  return {
    tidy,
    /** The finished tidy this user saw last (its `finished_at`), null for none or when the data cannot be read. */
    tidySeen: async (): Promise<string | null> => {
      try {
        const { value } = await api().call("frontend/get_user_data", { key: TIDY_SEEN_KEY });
        return typeof value === "string" ? value : null;
      } catch {
        return null;
      }
    },
    markTidySeen: (finishedAt: string): Promise<unknown> => api().call("frontend/set_user_data", { key: TIDY_SEEN_KEY, value: finishedAt }),
    mergePictures: (imageIds: string[]): Promise<MergeResult> => api().call("artframe_studio/library/merge", { image_ids: imageIds }),
    /** The pair is never proposed again; a tidy plan that held it as a group answers without it from the next status on. */
    keepApart: (first: string, second: string): Promise<null> => api().call("artframe_studio/library/keep_apart", { image_ids: [first, second] }),
  };
}
