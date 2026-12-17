/**
 * What the frame page says about the times and conditions of a slideshow: the words the sentence needs (Home
 * Assistant's date, the names of what the conditions mention, their status) and the value of the "Wann" row. The
 * times themselves are edited in the slideshow editor, never here. No DOM in here.
 */
import type { ConditionCandidates, RotationCondition, RotationStatus, TimeRule } from "../../api/contract";
import type { Store } from "../../data/store";
import { haToday } from "../../data/store-rules";
import { t } from "../../i18n";
import type { ConditionNames } from "../schedules/conditions-logic";
import { rulesClause } from "../schedules/slideshow-sentence";
import "../schedules/rules-strings";

/** What a sentence needs besides the rotation: Home Assistant's date, the names behind the conditions, their status. */
export interface WhenWords {
  today: string;
  names: ConditionNames;
  status?: RotationStatus;
}

/** Names the panel does not know yet: the sentence falls back to the object ids. */
export const NO_NAMES: ConditionNames = { persons: {}, entities: {} };

/** The words for a rotation at an instant: the bootstrap's time zone decides the date, never the browser's. */
export function whenWords(timeZone: string | undefined, nowMs: number, names: ConditionNames, status?: RotationStatus): WhenWords {
  return { today: haToday(timeZone, nowMs), names, ...(status ? { status } : {}) };
}

/** The names behind a `conditions/candidates` answer. */
export function conditionNames(c: ConditionCandidates): ConditionNames {
  return {
    persons: Object.fromEntries(c.persons.map((p) => [p.entity_id, p.name])),
    entities: Object.fromEntries(c.switches.map((s) => [s.entity_id, { name: s.name, on_label: s.on_label, off_label: s.off_label }])),
  };
}

/** The names behind a rotation's conditions, asked of Home Assistant (admins only; readers keep the object ids). */
export async function loadNames(store: Store, conditions: readonly RotationCondition[] | undefined): Promise<ConditionNames> {
  if (!store.state.isAdmin || !conditions || conditions.length === 0) return NO_NAMES;
  const include = conditions.flatMap((c) => (c.kind === "entity" && c.entity_id ? [c.entity_id] : []));
  return conditionNames(await store.actions.conditionCandidates(include));
}

/** The value of the "Wann" row: "Immer", or the short phrase of its rules ("Jeden Mittwoch von 14:00 bis 18:00 und werktags von 7:00 bis 9:00"). */
export function whenValue(rules: readonly TimeRule[], when: WhenWords): string {
  if (rules.length === 0) return t("when.always");
  const phrase = rulesClause(rules, { ...when, source: "", albumsOf: () => "" }, "sum.many");
  return phrase.charAt(0).toLocaleUpperCase() + phrase.slice(1);
}
