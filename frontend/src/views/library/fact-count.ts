import { t } from "../../i18n";
import type { Format } from "./logic";

/** The fact under the heading and on the phone: the count, or the count in the chosen format ("9 Bilder im Querformat"). */
export function factCount(format: Format | "all", count: number): string {
  return format === "all" ? t("lib.count", { n: count }) : t(`lib.fact.${format}`, { n: count });
}

/** While the first page loads and when the load failed the count is unknown: no count beats a false "0 Bilder". */
export function countUnknown(count: number, loading: boolean, failed: boolean): boolean {
  return count === 0 && (loading || failed);
}
