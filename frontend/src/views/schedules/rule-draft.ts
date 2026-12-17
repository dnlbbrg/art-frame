/**
 * The edits of one repeating time rule in the editor, as pure functions on a rule: a new one, the repeat unit, the
 * weekdays, the times, all day, the day "Bis" reaches, a tap in the month view. Each one returns the changed rule
 * (never mutates), and the ones that change something the owner did not touch say so in `say` for the card's polite
 * region. Dates are ISO dates of Home Assistant's calendar, handled as UTC day numbers.
 */
import type { RulesPreview, TimeRule } from "../../api/contract";
import { t } from "../../i18n";
import { dateWithWeekday, minutesOf, weekdayName } from "./rules-logic";

/** The wait after the last change before the rules are previewed; a month change or a tap previews at once. */
export const PREVIEW_DEBOUNCE_MS = 300;
/** At most this many rules in one slideshow (`rule_too_many`). */
export const MAX_RULES = 10;
/** The longest window of a rule, in days. */
const MAX_DAYS = 7;
/** A start date or an extra date may be at most this many days ahead (`rule_far`). */
const AHEAD_DAYS = 365;
const DAY_MS = 86_400_000;

export type RepeatUnit = TimeRule["repeat"];
/** The range of `every` per unit. */
export const EVERY_MAX: Record<RepeatUnit, number> = { daily: 365, weekly: 52, monthly: 12 };

/** A changed rule and, when something moved away from the focused control, what the polite region says. */
export interface Change {
  rule: TimeRule;
  say: string;
}

/** One bar of a rule on one day of the month grid, as the preview sends it. */
export type DayBar = RulesPreview["month"]["days"][number]["bars"][number];

const dayNumber = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY_MS;
const isoOf = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
/** 0 Monday to 6 Sunday. */
export const weekdayOfDate = (iso: string): number => (new Date(dayNumber(iso) * DAY_MS).getUTCDay() + 6) % 7;
const sorted = (dates: Iterable<string>): string[] => [...new Set(dates)].sort();

/** A new rule: weekly on today's weekday, 8:00 to 20:00, from today. The id is the first free of r1 to r10. */
export function newRule(today: string, existing: readonly Pick<TimeRule, "id">[] = []): TimeRule {
  const taken = new Set(existing.map((r) => r.id));
  const id = Array.from({ length: MAX_RULES }, (_, i) => `r${i + 1}`).find((x) => !taken.has(x)) ?? `r${MAX_RULES + 1}`;
  return {
    id,
    repeat: "weekly",
    every: 1,
    weekdays: [weekdayOfDate(today)],
    month_day: null,
    month_week: null,
    month_weekday: null,
    start_date: today,
    end_date: null,
    start: "08:00",
    end: "20:00",
    end_day: 0,
    skip: [],
    add: [],
    album_id: "",
  };
}

/** Another repeat unit: `every` stays when it fits the new range, else 1; the fields of the new unit start from the start date. */
export function setRepeat(rule: TimeRule, repeat: RepeatUnit): TimeRule {
  const every = rule.every >= 1 && rule.every <= EVERY_MAX[repeat] ? rule.every : 1;
  const base = { ...rule, repeat, every, weekdays: [] as number[], month_day: null, month_week: null, month_weekday: null };
  if (repeat === "weekly") return { ...base, weekdays: [weekdayOfDate(rule.start_date)] };
  if (repeat === "monthly") {
    const day = Number(rule.start_date.slice(8));
    return { ...base, month_day: day > 28 ? -1 : day };
  }
  return base;
}

/** A monthly rule on a day of the month (1 to 28, -1 the last). */
export function setMonthDay(rule: TimeRule, day: number): TimeRule {
  return { ...rule, month_day: day, month_week: null, month_weekday: null };
}

/** A monthly rule on the n-th weekday of the month (1 to 4, -1 the last). */
export function setMonthWeek(rule: TimeRule, nth: number, weekday: number): TimeRule {
  return { ...rule, month_day: null, month_week: nth, month_weekday: weekday };
}

/** The weekdays of a weekly rule, possibly none. `end_day` stays, so with one weekday the "Bis" day moves along with it and says so. */
export function setWeekdays(rule: TimeRule, days: readonly number[]): Change {
  const next = { ...rule, weekdays: [...new Set(days)].sort((a, b) => a - b) };
  const moved = rule.weekdays.length === 1 && next.weekdays.length === 1 && rule.weekdays[0] !== next.weekdays[0];
  const day = ((next.weekdays[0] ?? 0) + next.end_day) % 7;
  return { rule: next, say: moved && !isAllDay(rule) ? t("rule.untilMoved", { day: weekdayName(day) }) : "" };
}

/** A rule from 00:00 to 00:00 over one or more days. */
export function isAllDay(rule: Pick<TimeRule, "start" | "end" | "end_day">): boolean {
  return rule.start === "00:00" && rule.end === "00:00" && rule.end_day >= 1;
}

/**
 * New times. While the owner has not picked a day in the "Bis" menu (`picked` false) `end_day` follows the times by itself:
 * 0 when "Bis" is after "Von", else 1, and the change is said. A picked day never moves.
 */
export function setTimes(rule: TimeRule, start: string, end: string, picked: boolean): Change {
  const next = { ...rule, start, end };
  if (picked) return { rule: next, say: "" };
  next.end_day = minutesOf(end) > minutesOf(start) ? 0 : 1;
  // the next day is said for as long as it holds: a second edit that leaves it there must not take the sentence away again
  return { rule: next, say: next.end_day === 1 ? t("rule.endsNextDay") : next.end_day === rule.end_day ? "" : t("rule.endsSameDay") };
}

/** All day on: 00:00 to 00:00 over the days the window touched (1 to 7). Off: 8:00 to 20:00, one day less. */
export function setAllDay(rule: TimeRule, on: boolean): TimeRule {
  if (on === isAllDay(rule)) return rule;
  if (!on) return { ...rule, start: "08:00", end: "20:00", end_day: Math.max(0, rule.end_day - 1) };
  const endsAtMidnight = rule.end === "00:00" && rule.end_day > 0;
  const days = Math.min(MAX_DAYS, Math.max(1, rule.end_day + 1 - (endsAtMidnight ? 1 : 0)));
  return { ...rule, start: "00:00", end: "00:00", end_day: days };
}

/** The day "Bis" reaches, from the menu. */
export function setEndDay(rule: TimeRule, endDay: number): TimeRule {
  return { ...rule, end_day: endDay };
}

/** The "Bis" choices of the day menu: `id` is the `end_day`, `label` the words. */
export function untilOptions(rule: TimeRule): { id: number; label: string }[] {
  const weekday = rule.weekdays.length === 1 && rule.repeat === "weekly" ? rule.weekdays[0]! : null;
  const allDay = isAllDay(rule);
  // a window of a week and more than the times add would pass 7 days
  const weekLater = minutesOf(rule.end) <= minutesOf(rule.start);
  if (allDay) {
    return Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((k) => ({
      id: k,
      label: weekday !== null ? weekdayName(weekday + k - 1) : t(k === 1 ? "rule.allDayOnly" : k === 2 ? "rule.allDayNext" : "rule.allDayLater", { n: k - 1 }),
    }));
  }
  const last = weekLater ? MAX_DAYS : MAX_DAYS - 1;
  return Array.from({ length: last + 1 }, (_, k) => ({
    id: k,
    label:
      weekday !== null
        ? k === MAX_DAYS
          ? t("rule.weekLater", { weekday: weekdayName(weekday) })
          : weekdayName(weekday + k)
        : t(k === 0 ? "rule.sameDay" : k === 1 ? "rule.nextDay" : "rule.daysLater", { n: k }),
  }));
}

/** The occurrence a tap on `date` acts on: of this rule's bars that day the one whose own date it is, else the one that started latest. */
function occurrenceOf(date: string, bars: readonly DayBar[]): DayBar | undefined {
  return bars.find((b) => b.nominal === date) ?? [...bars].sort((a, b) => (a.nominal < b.nominal ? 1 : -1))[0];
}

/**
 * A tap on a day of the month view acts on one occurrence: an extra one goes, a skipped one comes back, a running one is
 * skipped, and on a day without an occurrence of this rule an extra one starts. Days before `today` do nothing, and no date
 * ever sits in both lists. `bars` are this rule's bars on that day.
 */
export function toggleDay(rule: TimeRule, date: string, bars: readonly DayBar[], today: string): Change {
  if (date < today) return { rule, say: "" };
  const hit = occurrenceOf(date, bars);
  const label = dateWithWeekday(hit?.nominal ?? date);
  const edit = (skip: string[], add: string[], key: string): Change => ({ rule: { ...rule, skip: sorted(skip), add: sorted(add) }, say: t(key, { day: label }) });
  if (!hit)
    return edit(
      rule.skip.filter((d) => d !== date),
      [...rule.add, date],
      "month.didAdd",
    );
  const own = hit.nominal;
  if (hit.state === "added")
    return edit(
      rule.skip,
      rule.add.filter((d) => d !== own),
      "month.didRemove",
    );
  if (hit.state === "skipped")
    return edit(
      rule.skip.filter((d) => d !== own),
      rule.add,
      "month.didRestore",
    );
  return edit(
    [...rule.skip, own],
    rule.add.filter((d) => d !== own),
    "month.didSkip",
  );
}

/** The rule without the exception dates that have no effect. */
export function withoutInert(rule: TimeRule, inertSkip: readonly string[], inertAdd: readonly string[]): TimeRule {
  return { ...rule, skip: rule.skip.filter((d) => !inertSkip.includes(d)), add: rule.add.filter((d) => !inertAdd.includes(d)) };
}

/** The keys of what is wrong with a rule that the editor can see without asking: they mirror the backend's checks (first one decides the meta line). */
export function ruleProblems(rule: TimeRule, today: string): string[] {
  const out: string[] = [];
  if (rule.repeat === "weekly" && rule.weekdays.length === 0) out.push("rule_no_days");
  const length = rule.end_day * 1440 + minutesOf(rule.end) - minutesOf(rule.start);
  if (length === 0) out.push("rule_empty");
  else if (length < 0) out.push("rule_ends_before_start");
  else if (length > MAX_DAYS * 1440) out.push("rule_too_long");
  if (rule.end_date && rule.end_date < rule.start_date) out.push("rule_dates");
  const limit = isoOf(dayNumber(today) + AHEAD_DAYS);
  if (rule.start_date > limit || rule.add.some((d) => d > limit)) out.push("rule_far");
  return out;
}

/** `rule_ends_before_start` as the key of its text: `rule.err.endsBeforeStart`. */
export function problemText(key: string): string {
  const name = key.replace(/^rule_/, "").replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
  return t(`rule.err.${name}`, { error: "" });
}
