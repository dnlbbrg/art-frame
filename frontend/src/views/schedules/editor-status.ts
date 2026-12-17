/** What the slideshow editor says about the running of the draft under its sentence: what keeps it from running, and that saving ends a running time. */
import type { Rotation, RulesPreview } from "../../api/contract";
import { t } from "../../i18n";
import "./conditions-strings";
import "./rules-strings";

/** The line under the sentence, first match wins: a missing condition, times that are all over, "not running right now" (a stored slideshow only). */
export function statusLine(preview: RulesPreview | null, hasRules: boolean, stored: boolean, brokenCondition: boolean): string {
  if (brokenCondition) return t("cond.block.broken");
  if (hasRules && preview?.ended) return t("when.ended");
  return hasRules && stored && preview?.active === false ? t("when.notNow") : "";
}

/** The stored slideshow runs now and the draft's preview says it would not: saving ends the running time at once. */
export function endsNow(stored: Pick<Rotation, "spans"> | null, nowMs: number, preview: RulesPreview | null): boolean {
  return !!stored?.spans?.some((s) => Date.parse(s.start) <= nowMs && nowMs < Date.parse(s.end)) && preview?.active === false;
}
