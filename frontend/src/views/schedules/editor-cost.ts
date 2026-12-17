/** The footer of the slideshow editor: what the draft costs in requests, as one line and a meter (a row you tap open on a phone). */
import { html, nothing, type TemplateResult } from "lit";
import "../../components/af-help";
import "../../components/af-list-item";
import { formatNumber, t } from "../../i18n";
import { intervalProblem } from "../frames/shows-logic";
import "./budget-meter";
import type { Rotation } from "../../api/contract";
import { DAY_MIN, type EditorBudget } from "./logic";
import "./strings";

export interface CostView {
  budget: EditorBudget;
  /** Requests a day the line names: the average day, or the busiest day with times, or the most with conditions. Null: not known (the backend gave no figure for a draft with times or conditions, which the panel cannot work out alone). */
  calls: number | null;
  /** "about" without times and conditions, "peak" with times, "max" with a condition. */
  kind: "about" | "peak" | "max";
  narrow: boolean;
  open: boolean;
  /** The figures are being asked for again. */
  previewing: boolean;
  /** The draft is refused (no figure can be trusted): the reason the form names stands in place of the cost, "" when the cost is known. */
  refused: string;
  /** The form already says that reason in place (an interval out of range under its own field): the footer keeps the cost away but does not repeat the sentence. */
  said: boolean;
  onToggle: (open: boolean) => void;
}

/**
 * The figure of a draft and what kind it is. A static slideshow needs none; with times or conditions the backend's figure is the only
 * one worth naming (the panel's own estimate knows nothing of them), so without it the figure is unknown; else the panel's estimate.
 * A picture every few days costs its requests on the day it changes and none in between: no average day exists, so the
 * estimate is named as the busiest day (the request budget counts per day).
 */
export function costOf(
  draft: Pick<Rotation, "mode" | "conditions" | "interval_minutes">,
  rules: number,
  row: { requests_per_day: number } | undefined,
  estimate: number,
): Pick<CostView, "calls" | "kind"> {
  const kind = draft.conditions?.length ? "max" : rules > 0 ? "peak" : longerThanADay(draft) ? "longPeak" : "about";
  if (kind === "longPeak") return { calls: draft.mode === "static" ? 0 : estimate, kind: "peak" };
  if (draft.mode === "static") return { calls: 0, kind };
  return { calls: kind === "about" ? estimate : (row?.requests_per_day ?? null), kind };
}

const longerThanADay = (draft: Pick<Rotation, "interval_minutes">): boolean => draft.interval_minutes > DAY_MIN;

/** The figure the line and the narrow row name, the same kind in both: about, the busiest day, or at most. No request at all reads "keine Abrufe", never "0 Abrufe". */
function figureWords(key: "cost" | "cost.short", v: { calls: number; kind: CostView["kind"] }): string {
  return v.calls > 0 ? t(`${key}.${v.kind}`, { n: v.calls, figure: formatNumber(v.calls) }) : t(`${key}.none`);
}

/** "Diese Diashow braucht etwa 21 Abrufe am Tag." with " Mit deinen anderen Diashows wird es knapp." when tight; over budget it says that instead. */
function costLine(v: Pick<CostView, "budget" | "calls" | "kind">): string {
  if (v.budget.blocked) return t("cost.over");
  if (v.calls === null) return "";
  const line = figureWords("cost", { calls: v.calls, kind: v.kind });
  return v.budget.level === "tight" ? `${line}${t("cost.tight")}` : line;
}

/**
 * What the footer says when no figure came: the reason Save is off stands in for the cost, except the budget (its meter
 * says it) and an interval out of range, which the form names under its own field: that one keeps the cost away and is
 * not written twice.
 */
export function costRefusal(reason: string, noFigure: boolean, minutes: number): Pick<CostView, "refused" | "said"> {
  const range = intervalProblem(minutes);
  const refused = noFigure && reason !== t("sched.ed.block.budget") ? reason : "";
  return { refused, said: refused !== "" && range !== null && refused === t(`often.${range}`) };
}

export function renderCost(v: CostView, share: number): TemplateResult {
  const b = v.budget;
  const meter = html`<div
    class="meter"
    role="img"
    aria-label=${t("cost.meterLabel", { used: formatNumber(b.fills.used), others: formatNumber(b.fills.others), mine: formatNumber(b.fills.mine), share: formatNumber(share) })}
  >
    <af-budget-meter compact .used=${b.fills.used} .others=${b.fills.others} .mine=${b.fills.mine} .share=${share} .projected=${null} level=${b.level} ?stale=${v.previewing}></af-budget-meter>
  </div>`;
  // an unknown figure says nothing (the meter stands alone until the backend answers) rather than a guess
  const known = v.calls !== null || b.blocked;
  const line =
    v.refused !== ""
      ? v.said
        ? nothing
        : html`<p class="line err">${v.refused}</p>`
      : known
        ? html`<p class="line"><span>${costLine(v)}</span> <af-help topic="help.budget" about=${t("term.budget")}></af-help></p>`
        : nothing;
  // a draft over the budget or one that cannot be saved always shows its reason, even on a phone
  const stuck = b.blocked || v.refused !== "";
  const expanded = !v.narrow || v.open || stuck;
  return html`<div class="budget ${b.level} ${v.previewing ? "stale" : ""}" aria-live="polite">
    ${
      v.narrow
        ? html`<af-list-item class="bhead" density="compact" expandable .expanded=${expanded} ?disabled=${stuck} @af-expand=${(e: CustomEvent<{ expanded: boolean }>) => v.onToggle(e.detail.expanded)}>
            ${meter}${stuck || v.calls === null ? nothing : html`<span slot="trailing">${figureWords("cost.short", { calls: v.calls, kind: v.kind })}</span>`}
          </af-list-item>`
        : meter
    }
    ${expanded ? line : nothing}
  </div>`;
}
