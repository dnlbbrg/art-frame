/** The "only when" conditions of a slideshow, what the backend answers about them and the nobody-home record, split from contract.ts (re-exported there). */

type ConditionKind = "presence" | "entity";

/** One state condition of a rotation: it runs only while all of them hold. */
export interface RotationCondition {
  kind: ConditionKind;
  /** Entity kind only. */
  entity_id: string | null;
  /** Presence only: empty means every person. */
  persons: string[];
  /** Presence "home" or "away"; entity "on" or "off". */
  state: "on" | "off" | "home" | "away";
}

interface ConditionStatus {
  /** The place of the condition in the rotation's list. */
  index: number;
  holds: boolean;
  /** The entity is not in Home Assistant although Home Assistant has started. */
  broken: boolean;
  /** Presence only: the names of the counted persons that are home now. */
  detail: string[] | null;
}

export interface RotationStatus {
  holds: boolean;
  conditions: ConditionStatus[];
}

/** A person or switch a condition can name (`conditions/candidates`). */
export interface ConditionCandidate {
  entity_id: string;
  name: string;
  area: string | null;
  state: string;
  on_label: string | null;
  off_label: string | null;
  /** Persons: at least one device tracker. */
  tracked: boolean;
}

export interface ConditionCandidates {
  persons: ConditionCandidate[];
  switches: ConditionCandidate[];
}

/** Which frames pause while nobody is home, who counts and what it saved (`sleep/nobody_home`). */
export interface NobodyHome {
  device_ids: string[];
  /** Readers get none. */
  persons: string[];
  away: boolean;
  away_since: string | null;
  /** Skipped changes in the last 30 days, per frame with any. */
  skipped_30d: Record<string, number>;
}
