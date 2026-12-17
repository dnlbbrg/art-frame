/** The repeating time rules of a slideshow and what the backend answers about them (`rotation/preview_rules`), split from contract.ts (re-exported there). */

type RuleRepeat = "daily" | "weekly" | "monthly";

/** One repeating time of a rotation: it runs while any of its rules is active. Dates are ISO dates, times "HH:MM" on Home Assistant's wall clock. */
export interface TimeRule {
  id: string;
  repeat: RuleRepeat;
  every: number;
  /** Weekly only: the weekdays an occurrence starts on, 0 Monday to 6 Sunday. */
  weekdays: number[];
  /** Monthly only: a day 1 to 28 or -1 (last), or the n-th (1 to 4 or -1) weekday of the month. */
  month_day: number | null;
  month_week: number | null;
  month_weekday: number | null;
  /** Counting starts here; nothing runs before 00:00 of this date. */
  start_date: string;
  /** The last date an occurrence may start on, inclusive. */
  end_date: string | null;
  start: string;
  end: string;
  /** Days from the occurrence's start date to its end date, 0 to 7. */
  end_day: number;
  /** Occurrence dates that do not happen. */
  skip: string[];
  /** Extra occurrence dates. */
  add: string[];
  /** "" for the slideshow's own source, else the album that replaces it while the rule is active. */
  album_id: string;
}

/** What a rotation does outside its rules: send nothing, or run with its own source. */
export type Outside = "hold" | "source";

/** One stretch in which a rotation's rule is active (UTC instants), as the backend computed it. */
export interface RotationSpan {
  start: string;
  end: string;
  rule_id: string;
  album_id: string;
}

/** One occurrence of a rule as wall clock strings in Home Assistant's zone. */
export interface WallOccurrence {
  rule_id: string;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  all_day: boolean;
  now: boolean;
  added: boolean;
  clipped: boolean;
}

export interface RulePreview {
  rule_id: string;
  next: WallOccurrence | null;
  first: WallOccurrence | null;
  /** The Monday of the start date's week (weekly rules only). */
  week_zero: string | null;
  ended: boolean;
  inert_skip: string[];
  inert_add: string[];
}

/** The part of one occurrence that falls on one day of the month grid, as minutes 0 to 1440. */
interface MonthBar {
  from: number;
  to: number;
  rule_id: string;
  state: "on" | "skipped" | "added";
  /** The occurrence's own date: a tap on the Sunday of a weekend skips the Friday it belongs to. */
  nominal: string;
}

export interface RulesPreview {
  /** Home Assistant's local date at the time of the answer. */
  today: string;
  time_zone: string;
  errors: { rule_id: string; key: string }[];
  next: WallOccurrence[];
  rules: RulePreview[];
  month: { month: string; days: { date: string; bars: MonthBar[] }[] };
  active: boolean;
  ended: boolean;
}
