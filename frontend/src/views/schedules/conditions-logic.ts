/**
 * The words of a slideshow's "Nur wenn" conditions as they read at the end of its sentence ("jemand zu Hause ist",
 * "Gästemodus aus ist"). Pure: the names and state labels come in as arguments.
 */
import type { ConditionCandidate, RotationCondition, RotationStatus } from "../../api/contract";
import { t } from "../../i18n";
import "./conditions-strings";
import { listWords } from "./rules-logic";

/** What the conditions name: person entity id to display name, switch entity id to its name and state words (`conditions/candidates`). */
export interface ConditionNames {
  persons: Readonly<Record<string, string>>;
  entities: Readonly<Record<string, Pick<ConditionCandidate, "name" | "on_label" | "off_label">>>;
}

/** The part of a name an entity id carries when the panel does not know the entity: "person.kim" is "kim". */
const objectId = (entityId: string): string => entityId.slice(entityId.indexOf(".") + 1);

function presenceWords(c: RotationCondition, names: ConditionNames): string {
  const who = c.persons.map((id) => names.persons[id] ?? objectId(id));
  if (c.state === "away") return who.length === 0 ? t("cond.part.nobodyHome") : t("cond.part.personAway", { n: who.length, names: listWords(who) });
  return who.length === 0 ? t("cond.part.someoneHome") : t("cond.part.personsHome", { names: listWords(who, "disjunction") });
}

/** A switch condition's entity by name and the state it waits for, in the entity's own words ("Fenster Küche", "offen"). */
export function entityParts(c: RotationCondition, names: ConditionNames): { name: string; state: string } {
  const id = c.entity_id ?? "";
  const known = names.entities[id];
  const on = c.state === "on";
  return { name: known?.name ?? id, state: (on ? known?.on_label : known?.off_label) ?? t(on ? "cond.part.on" : "cond.part.off") };
}

const entityWords = (c: RotationCondition, names: ConditionNames): string => t("cond.part.entity", entityParts(c, names));

/**
 * One part per condition, in the order stored: "jemand zu Hause ist", "Kim unterwegs ist", "Gästemodus aus ist". A
 * broken condition (its entity is gone from Home Assistant) is left out: its own line says it is broken.
 */
export function conditionParts(conditions: readonly RotationCondition[], names: ConditionNames, status?: RotationStatus): string[] {
  return conditions.flatMap((c, index) => {
    if (status?.conditions.some((s) => s.index === index && s.broken)) return [];
    if (c.kind === "presence") return [presenceWords(c, names)];
    return c.entity_id ? [entityWords(c, names)] : [];
  });
}
