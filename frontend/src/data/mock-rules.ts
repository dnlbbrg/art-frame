/**
 * The date half of the backend's rule engine (`time_rules.py`) for the mock transport, the lab and the screenshots only:
 * which occurrences a rule has, with no time zone. The shipped panel never computes occurrences, it reads the spans the
 * backend sends. The copy is bound to `tests/fixtures/time_rule_vectors.json` by `rules-mirror.test.ts`.
 *
 * All date arithmetic runs on UTC day numbers (`Date.UTC(y, m - 1, d) / 86_400_000`), weekdays and month lengths come
 * from the UTC getters of such values. Nothing here reads or writes a local date (a local getter or setter, a subtraction
 * of local dates): across a switch weekend in a daylight saving zone that gives 13.96 or 14.04 days, so the vectors would
 * pass on a laptop in UTC and fail on one in Berlin.
 */
import type { TimeRule } from "../api/contract";

const DAY_MS = 86_400_000;
const RULE_MAX_DAYS = 7;

/** One occurrence on the wall clock; `start` and `end` are "YYYY-MM-DDTHH:MM", `nominal` an ISO date. */
export interface MirrorOccurrence {
  rule_id: string;
  nominal: string;
  start: string;
  end: string;
  state: "on" | "skipped" | "added";
  clipped: boolean;
}

/** A date as its UTC day number. */
export const dayOf = (iso: string): number => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DAY_MS;
/** A UTC day number as an ISO date. */
export const isoOf = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);
/** Monday based weekday of a day number. */
export const weekdayOf = (day: number): number => (new Date(day * DAY_MS).getUTCDay() + 6) % 7;
/** Minutes since midnight of "HH:MM". */
export const minutesOf = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const monthLength = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();
const monday = (day: number): number => day - weekdayOf(day);
const pad = (n: number): string => String(n).padStart(2, "0");

/** A wall clock instant counted in minutes from the epoch day, as "YYYY-MM-DDTHH:MM". */
export const wallText = (minutes: number): string => `${isoOf(Math.floor(minutes / 1440))}T${pad(Math.floor(mod(minutes, 1440) / 60))}:${pad(mod(minutes, 60))}`;

/** Whether stepping the rhythm of the rule is safe and ends in dates (the backend's `_iterable`). */
function iterable(rule: TimeRule): boolean {
  if (rule.every < 1) return false;
  if (rule.repeat === "weekly") return rule.weekdays.length > 0 && rule.weekdays.every((d) => d >= 0 && d <= 6);
  if (rule.repeat === "monthly") {
    if (rule.month_day !== null) return rule.month_day === -1 || (rule.month_day >= 1 && rule.month_day <= 31);
    return [-1, 1, 2, 3, 4].includes(rule.month_week ?? 0) && rule.month_weekday !== null && rule.month_weekday >= 0 && rule.month_weekday <= 6;
  }
  return rule.repeat === "daily";
}

/** The date of the rule in one month, or null when the month has no such day (a monthly rule). */
function monthDate(rule: TimeRule, year: number, month: number): number | null {
  const last = monthLength(year, month);
  const first = Date.UTC(year, month - 1, 1) / DAY_MS;
  if (rule.month_day !== null) {
    const day = rule.month_day === -1 ? last : rule.month_day;
    return day <= last ? first + day - 1 : null;
  }
  const weekday = rule.month_weekday ?? 0;
  if (rule.month_week === -1) return first + last - 1 - mod(weekdayOf(first + last - 1) - weekday, 7);
  const day = 1 + mod(weekday - weekdayOf(first), 7) + 7 * ((rule.month_week ?? 1) - 1);
  return day <= last ? first + day - 1 : null;
}

/** Steps the rhythm from `first` on, ascending, without the end date (the backend's `_rhythm`). */
function* rhythm(rule: TimeRule, first: number): Generator<number> {
  const start = dayOf(rule.start_date);
  if (rule.repeat === "daily") {
    for (let day = first + mod(start - first, rule.every); ; day += rule.every) yield day;
  } else if (rule.repeat === "weekly") {
    const week0 = monday(start);
    const weekdays = [...new Set(rule.weekdays)].sort((a, b) => a - b);
    let week = Math.floor((monday(first) - week0) / 7);
    week += mod(-week, rule.every);
    for (; ; week += rule.every) {
      for (const weekday of weekdays) if (week0 + 7 * week + weekday >= first) yield week0 + 7 * week + weekday;
    }
  } else {
    const at = new Date(first * DAY_MS);
    const from = new Date(start * DAY_MS);
    let index = at.getUTCFullYear() * 12 + at.getUTCMonth();
    index += mod(from.getUTCFullYear() * 12 + from.getUTCMonth() - index, rule.every);
    for (; ; index += rule.every) {
      const found = monthDate(rule, Math.floor(index / 12), (index % 12) + 1);
      if (found !== null && found >= first) yield found;
    }
  }
}

/** The nominal dates from `first` (a day number) on, ascending, stopping after the end date. */
export function* iterNominal(rule: TimeRule, first: number): Generator<number> {
  if (!iterable(rule)) return;
  const last = rule.end_date ? dayOf(rule.end_date) : Infinity;
  for (const day of rhythm(rule, first)) {
    if (day > last) return;
    yield day;
  }
}

/** The nominal dates from `first` to `last`, both inclusive. */
export function nominalDates(rule: TimeRule, first: number, last: number): number[] {
  const out: number[] = [];
  for (const day of iterNominal(rule, first)) {
    if (day > last) break;
    out.push(day);
  }
  return out;
}

/** The window on a day as wall minutes [start, end). */
const windowOn = (rule: TimeRule, day: number): [number, number] => [day * 1440 + minutesOf(rule.start), (day + rule.end_day) * 1440 + minutesOf(rule.end)];

const occurrence = (rule: TimeRule, nominal: number, start: number, end: number, state: MirrorOccurrence["state"], clipped: boolean): MirrorOccurrence => ({
  rule_id: rule.id,
  nominal: isoOf(nominal),
  start: wallText(start),
  end: wallText(end),
  state,
  clipped,
});

/** The occurrence the rhythm gives on a day, clipped at 00:00 of the start date, or null when it ends before it. */
function rhythmOccurrence(rule: TimeRule, day: number): MirrorOccurrence | null {
  const [start, end] = windowOn(rule, day);
  const cut = dayOf(rule.start_date) * 1440;
  if (end <= cut) return null;
  return occurrence(rule, day, Math.max(start, cut), end, "on", start < cut);
}

/** The occurrences with a nominal date in the range, ordered by start; skipped ones are left out or, with `withSkipped`, marked. */
export function wallOccurrences(rule: TimeRule, first: number, last: number, withSkipped = false): MirrorOccurrence[] {
  const nominal = new Set(nominalDates(rule, first, last));
  const skip = new Set(rule.skip.map(dayOf));
  const add = new Set(rule.add.map(dayOf).filter((d) => d >= first && d <= last));
  const out: MirrorOccurrence[] = [];
  for (const day of [...new Set([...nominal, ...add])].sort((a, b) => a - b)) {
    const found = nominal.has(day) ? rhythmOccurrence(rule, day) : null;
    const skipped = found !== null && skip.has(day);
    if (skipped && withSkipped) out.push({ ...found, state: "skipped" });
    if (add.has(day) && (found === null || skipped || found.clipped)) {
      const [start, end] = windowOn(rule, day);
      out.push(occurrence(rule, day, start, end, "added", false));
    } else if (found !== null && !skipped) out.push(found);
  }
  // ISO strings of one shape sort like the instants they name
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.nominal < b.nominal ? -1 : a.nominal > b.nominal ? 1 : 0));
}

/** The occurrence the rhythm gives on a day when that day is a nominal date, else null. */
function rhythmOn(rule: TimeRule, day: number): MirrorOccurrence | null {
  return iterNominal(rule, day).next().value === day ? rhythmOccurrence(rule, day) : null;
}

/** The skip and add dates that have no effect now, sorted. Nothing is rewritten, so changing the rule back counts them again. */
export function inertExceptions(rule: TimeRule): { skip: string[]; add: string[] } {
  const skip = new Set(rule.skip.map(dayOf));
  const sorted = (days: Iterable<number>): number[] => [...days].sort((a, b) => a - b);
  return {
    skip: sorted(skip)
      .filter((d) => rhythmOn(rule, d) === null)
      .map(isoOf),
    add: sorted(rule.add.map(dayOf))
      .filter((d) => {
        const found = rhythmOn(rule, d);
        return found !== null && !found.clipped && !skip.has(d);
      })
      .map(isoOf),
  };
}

/** The first occurrence of the rhythm that happens, from the start date on. */
function firstRhythmOccurrence(rule: TimeRule): MirrorOccurrence | null {
  const skip = new Set(rule.skip.map(dayOf));
  let seen = 0;
  // at most 7 nominal dates lie before the start date, then one per skip, then one that happens
  for (const day of iterNominal(rule, dayOf(rule.start_date) - RULE_MAX_DAYS)) {
    if (seen++ > skip.size + RULE_MAX_DAYS) break;
    const found = rhythmOccurrence(rule, day);
    if (found !== null && !skip.has(day)) return found;
  }
  return null;
}

/** The first occurrence that happens from the start date on (a clipped one included), or the earliest add date when that comes first. */
export function firstOccurrence(rule: TimeRule): MirrorOccurrence | null {
  const found = firstRhythmOccurrence(rule);
  const adds = rule.add.map(dayOf).sort((a, b) => a - b);
  if (adds.length === 0) return found;
  const [start, end] = windowOn(rule, adds[0]!);
  // by start, not by nominal date: a clipped occurrence starts at its cut, after an early add
  if (found !== null && (found.start < wallText(start) || (found.start === wallText(start) && !found.clipped))) return found;
  return occurrence(rule, adds[0]!, start, end, "added", false);
}
