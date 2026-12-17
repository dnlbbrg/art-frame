import { helpUrl, type HelpKey } from "../../data/help";
import { t } from "../../i18n";

/** The guide topic for a rejected upload, by the server's or the browser's reason. */
export function rejectionHelp(code: string | undefined): HelpKey {
  if (code === "heic") return "help.library.heicError";
  if (code === "too_large" || code === "size" || code === "too_many_pixels") return "help.library.tooLarge";
  if (code === "disk_full") return "help.repair.storageLow";
  return "help.library.formats";
}

/** A toast action that opens a guide section in a new tab. */
export function guideAction(key: HelpKey): { label: string; run: () => void } {
  return { label: t("help.more"), run: () => void window.open(helpUrl(key), "_blank", "noopener,noreferrer") };
}
