/** The "Am" row of a monthly rule: on a day of the month or on the n-th weekday, each with the menus that name it. */
import { html, type TemplateResult } from "lit";
import type { TimeRule } from "../../api/contract";
import "../../components/af-icon";
import "../../components/af-list-item";
import "../../components/af-menu";
import { t } from "../../i18n";
import { setMonthDay, setMonthWeek, weekdayOfDate } from "./rule-draft";
import { weekdayName } from "./rules-logic";
import "./rules-strings";

const NTH = [1, 2, 3, 4, -1];
const MONTH_DAYS = [...Array.from({ length: 28 }, (_, i) => i + 1), -1];

/** The closed look of a menu choice: its current value and a chevron. */
export function pickerTrigger(label: string): TemplateResult {
  return html`<af-list-item slot="trigger" class="picker" density="compact">${label}<af-icon slot="trailing" name="chevron-down"></af-icon></af-list-item>`;
}

export function renderMonthly(r: TimeRule, edit: (rule: TimeRule) => void): TemplateResult {
  const byWeek = r.month_week !== null;
  const day = r.month_day ?? 1;
  const nth = (n: number): string => t(`rule.nth.${n === -1 ? "last" : n}`);
  const dayName = (n: number): string => (n === -1 ? t("rule.monthLast") : t("rule.monthDayN", { n }));
  const menu = (name: string, label: string, items: { id: string; label: string; checked: boolean }[], pick: (id: string) => void): TemplateResult =>
    html`<af-menu class=${name} label=${label} .items=${items} @af-select=${(e: CustomEvent<{ id: string }>) => pick(e.detail.id)}
      >${pickerTrigger(items.find((i) => i.checked)?.label ?? "")}</af-menu
    >`;
  const weekday = r.month_weekday ?? weekdayOfDate(r.start_date);
  return html`<div>
    <div class="label">${t("rule.onMonth")}</div>
    <div class="group" role="radiogroup" aria-label=${t("rule.onMonth")}>
      <af-list-item
        radio
        density="compact"
        data-key="by-day"
        ?selected=${!byWeek}
        @af-activate=${() => !byWeek || edit(setMonthDay(r, Number(r.start_date.slice(8)) > 28 ? -1 : Number(r.start_date.slice(8))))}
      >
        ${t("rule.monthDay", { day: dayName(day) })}
      </af-list-item>
      <af-list-item radio density="compact" data-key="by-week" ?selected=${byWeek} @af-activate=${() => byWeek || edit(setMonthWeek(r, 1, weekdayOfDate(r.start_date)))}>
        ${t("rule.monthWeek", { nth: nth(r.month_week ?? 1), weekday: weekdayName(weekday) })}
      </af-list-item>
    </div>
    <div class="row2 detail">
      ${
        byWeek
          ? html`${menu(
              "nth",
              t("rule.onMonth"),
              NTH.map((n) => ({ id: String(n), label: nth(n), checked: n === r.month_week })),
              (id) => edit(setMonthWeek(r, Number(id), weekday)),
            )}
            ${menu(
              "weekday",
              t("rule.on"),
              [0, 1, 2, 3, 4, 5, 6].map((d) => ({ id: String(d), label: weekdayName(d), checked: d === weekday })),
              (id) => edit(setMonthWeek(r, r.month_week ?? 1, Number(id))),
            )}`
          : menu(
              "day",
              t("rule.onMonth"),
              MONTH_DAYS.map((n) => ({ id: String(n), label: dayName(n), checked: n === day })),
              (id) => edit(setMonthDay(r, Number(id))),
            )
      }
    </div>
  </div>`;
}
