/** What the month view of a rule card draws: the preview's bars with the draft's exceptions laid over them, so a tap shows at once, before the next answer. */
import type { RulesPreview, TimeRule } from "../../api/contract";
import type { MonthDay } from "../../components/af-month";
import { labelFor } from "./occurrence-words";
import { isAllDay, type DayBar } from "./rule-draft";
import { minutesOf } from "./rules-logic";

const DAY_MS = 86_400_000;
const shift = (iso: string, days: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * The bar an extra day of the draft draws on `date` before the preview has answered (or when it never does): the rule's own times
 * on the extra day and what is left of a longer window on the days after it. Null when the window does not reach `date`.
 */
function addedBar(rule: TimeRule, nominal: string, date: string): DayBar | null {
  const k = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${nominal}T00:00:00Z`)) / DAY_MS);
  const days = isAllDay(rule) ? rule.end_day : rule.end_day + 1;
  if (k < 0 || k >= days) return null;
  const from = k === 0 && !isAllDay(rule) ? minutesOf(rule.start) : 0;
  const to = k === rule.end_day && !isAllDay(rule) ? minutesOf(rule.end) : 1440;
  return to > from ? { from, to, rule_id: rule.id, state: "added", nominal } : null;
}

/**
 * The bars of one day as the draft's lists say they are: an occurrence of this rule that the draft skips is skipped, one it no longer
 * skips runs, an extra one the draft no longer lists is gone and one it lists is there, also while the preview has not heard of it.
 * Bars of other rules stay as they are.
 */
function effectiveBars(rule: TimeRule, date: string, bars: readonly DayBar[]): DayBar[] {
  const kept = bars.flatMap((b): DayBar[] => {
    if (b.rule_id !== rule.id) return [b];
    if (b.state === "added") return rule.add.includes(b.nominal) ? [b] : [];
    return [{ ...b, state: rule.skip.includes(b.nominal) ? "skipped" : "on" }];
  });
  const known = new Set(kept.filter((b) => b.rule_id === rule.id).map((b) => b.nominal));
  return [...kept, ...rule.add.filter((n) => !known.has(n)).flatMap((n) => addedBar(rule, n, date) ?? [])];
}

/** The days of the grid for one rule: its own bars, the other rules' bars, the skipped ones, the extra days and each day's accessible name. */
export function monthDays(rule: TimeRule, month: RulesPreview["month"] | undefined): MonthDay[] {
  // an extra day the preview does not list (no answer yet, none at all) is a day of the grid too
  const listed = new Set((month?.days ?? []).map((d) => d.date));
  const extra = rule.add.flatMap((n) => Array.from({ length: rule.end_day + 1 }, (_, k) => shift(n, k))).filter((d) => !listed.has(d));
  const days = [...(month?.days ?? []), ...[...new Set(extra)].map((date) => ({ date, bars: [] as DayBar[] }))];
  return days.map((d) => {
    const bars = effectiveBars(rule, d.date, d.bars);
    return {
      date: d.date,
      added: rule.add.includes(d.date),
      label: labelFor(d.date, bars, rule),
      bars: bars.map((b) => ({ from: b.from, to: b.to, tone: b.rule_id !== rule.id ? "other" : b.state === "skipped" ? "skipped" : "own" })),
    };
  });
}

/** This rule's bars on one day, as the draft's lists say. */
export function ownBarsOn(rule: TimeRule, month: RulesPreview["month"] | undefined, date: string): DayBar[] {
  return effectiveBars(rule, date, month?.days.find((d) => d.date === date)?.bars ?? []).filter((b) => b.rule_id === rule.id);
}
