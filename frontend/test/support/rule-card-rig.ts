import type { Album, RulesPreview, TimeRule } from "../../src/api/contract";
import { previewRules } from "../../src/data/mock-rules-serve";
import type { AfRuleCard } from "../../src/views/schedules/rule-card";
import "../../src/views/schedules/rule-card";
import { NOW } from "./editor-direct";
import { settle } from "./schedules-components";

/** Home Assistant's date at `NOW`, a Thursday. */
export const TODAY = "2026-12-10";

/** A weekly rule on Fridays 16:00 to Sunday 18:00, counted from 27 November; `over` changes it. */
export const rule = (over: Partial<TimeRule> = {}): TimeRule => ({
  id: "r1",
  repeat: "weekly",
  every: 1,
  weekdays: [4],
  month_day: null,
  month_week: null,
  month_weekday: null,
  start_date: "2026-11-27",
  end_date: null,
  start: "16:00",
  end: "18:00",
  end_day: 2,
  skip: [],
  add: [],
  album_id: "",
  ...over,
});

export interface CardOptions {
  expanded?: boolean;
  albums?: Album[];
  /** The albums "Ändern" offers; null for a source without albums. */
  choices?: Album[] | null;
  month?: string;
  /** The preview follows an edit only when asked: until then the card shows the draft's lists over the old bars. */
  followPreview?: boolean;
  /** No preview at all. */
  noPreview?: boolean;
}

const previewOf = (r: TimeRule, month: string): RulesPreview => previewRules([r], month, 5, NOW, "Europe/Berlin");

/**
 * One rule card the way the "Wann?" section holds it: it takes the rule it sent back (`af-rule`), the month it asked for
 * (`af-month-change`) and, after `answer()`, a fresh preview. `edits` are the rules it sent, `months` the months it asked for.
 */
export async function ruleCard(r: TimeRule, opts: CardOptions = {}) {
  const el = document.createElement("af-rule-card") as AfRuleCard;
  const edits: { rule: TimeRule; immediate: boolean }[] = [];
  const months: string[] = [];
  const removed: number[] = [];
  const month = opts.month ?? "2026-12";
  el.rule = r;
  el.today = TODAY;
  el.month = month;
  el.expanded = opts.expanded ?? true;
  el.albums = opts.albums ?? [];
  el.choices = opts.choices === undefined ? [] : opts.choices;
  if (!opts.noPreview) el.preview = previewOf(r, month);
  const answer = async (): Promise<void> => {
    el.preview = previewOf(el.rule, el.month);
    await settle(el);
  };
  el.addEventListener("af-rule", (e) => {
    const detail = (e as CustomEvent<{ rule: TimeRule; immediate: boolean }>).detail;
    edits.push(detail);
    el.rule = detail.rule;
    if (opts.followPreview) void answer();
  });
  el.addEventListener("af-month-change", (e) => {
    el.month = (e as CustomEvent<{ month: string }>).detail.month;
    months.push(el.month);
  });
  el.addEventListener("af-remove", () => removed.push(1));
  document.body.append(el);
  await settle(el);
  return { el, edits, months, removed, answer };
}
