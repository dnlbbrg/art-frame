import type { BatteryWhatIf, Rotation } from "../../api/contract";
import { span } from "../../data/battery-span";
import { currentLanguage, formatClock, t } from "../../i18n";
import { dayDistance } from "./logic";

/** `3 h`, `45 min`: whole hours when the minutes allow. */
export function intervalLabel(minutes: number): string {
  return minutes >= 60 && minutes % 60 === 0 ? t("sched.unit.hLabel", { n: minutes / 60 }) : t("sched.unit.minLabel", { n: minutes });
}

/** Line 1 of a rotation row: "Alle 3 Std. zufällig aus Natur". */
export function summary(r: Rotation, albumName: string): string {
  return t(r.order === "shuffle" ? "sched.sum.shuffle" : "sched.sum.sequential", { interval: intervalLabel(r.interval_minutes), album: albumName });
}

/** Line 2 of a rotation row: where it runs, then the window count when there is one: "Wohnzimmer, 2 Zeitfenster". */
export function placeLine(r: Rotation, targets: string[]): string {
  return [targets.join(", "), r.windows.length > 0 && r.source === "albums" && r.mode !== "static" ? t("sched.sum.windows", { n: r.windows.length }) : ""].filter(Boolean).join(", ");
}

/** Standalone label (a heading, a table cell): "16:00" today, "Morgen, 7:00" tomorrow, "Mo, 7:00" later. */
export function timeLabel(at: Date, now: Date): string {
  const clock = formatClock(at);
  const days = dayDistance(at, now);
  if (days <= 0) return clock;
  const day = days === 1 ? t("sched.tomorrow") : new Intl.DateTimeFormat(currentLanguage(), { weekday: "short" }).format(at).replace(".", "");
  return t("sched.label.day", { day, time: clock });
}

/** The same moment inside a sentence: "um 16:00", "morgen um 7:00", "am Montag um 7:00". */
export function whenPhrase(at: Date, now: Date): string {
  const time = formatClock(at);
  const days = dayDistance(at, now);
  if (days <= 0) return t("sched.when.today", { time });
  if (days === 1) return t("sched.when.tomorrow", { time });
  return t("sched.when.later", { day: new Intl.DateTimeFormat(currentLanguage(), { weekday: "long" }).format(at), time });
}

/** Time left until midnight as a duration, never like a clock time: "2 Std. 29 Min.", "40 Min.", "weniger als 1 Min.". */
export function untilNewDay(now: Date): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const ms = Math.max(0, midnight - now.getTime());
  if (ms < 60_000) return t("set.budget.left.less");
  const minutes = Math.ceil(ms / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t("set.budget.left.m", { m });
  return t(m === 0 ? "set.budget.left.h" : "set.budget.left.hm", { h, m });
}

/** "A, B und C" in the current language. */
export function joinNames(names: string[]): string {
  return new Intl.ListFormat(currentLanguage(), { style: "long", type: "conjunction" }).format(names);
}

const DAY_MINUTES = 1440;

export interface BatteryRow {
  /** The interval this row is about: "15 Min.", "2 Std.", "1 Tag". */
  label: string;
  /** How long the battery lasts at it: "3 bis 4 Monate", "mindestens 3 Wochen". */
  range: string;
  /** The frame's plan runs this rate now, whichever row is picked. */
  now: boolean;
  /** The interval the editor has picked. */
  picked: boolean;
}

/**
 * The battery rows of one frame in the rotation editor. Without a split a slower interval only
 * repeats the cautious end, so those rows are left out (the picked and the running one stay) and `bounds` asks
 * for the one sentence instead. Pure display of what `preview_usage` sent, so changing the interval makes no request.
 */
export function batteryRows(rows: readonly BatteryWhatIf[], pickedMinutes: number): { rows: BatteryRow[]; bounds: boolean } {
  const lang = currentLanguage() === "de" ? "de" : "en";
  const pickedPerDay = DAY_MINUTES / Math.max(1, pickedMinutes);
  const isPicked = (w: BatteryWhatIf): boolean => Math.round(DAY_MINUTES / w.per_day) === pickedMinutes;
  const reference = rows.find((w) => w.current)?.per_day ?? pickedPerDay;
  const shown = rows.filter((w) => w.method !== "bounds" || w.per_day > reference || w.current || isPicked(w));
  const label = (w: BatteryWhatIf): string => {
    const minutes = Math.round(DAY_MINUTES / w.per_day);
    return minutes >= DAY_MINUTES ? t("sched.ed.batteryDay") : intervalLabel(minutes);
  };
  return {
    rows: shown.map((w) => ({ label: label(w), range: span(w.days_low, w.days_high, lang), now: w.current, picked: isPicked(w) })),
    bounds: rows.some((w) => w.method === "bounds") && !shown.some(isPicked),
  };
}

/** The same time left, spelled out for a sentence: "9 Stunden und 28 Minuten", "40 Minuten", "weniger als einer Minute". */
export function untilNewDaySpelled(now: Date): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const ms = Math.max(0, midnight - now.getTime());
  if (ms < 60_000) return t("sched.left.less");
  const minutes = Math.ceil(ms / 60_000);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const hours = t("sched.words.h", { n: h });
  const mins = t("sched.words.min", { n: m });
  return h === 0 ? mins : m === 0 ? hours : t("sched.left.hm", { h: hours, m: mins });
}

/** An interval as words for a sentence: "20 Minuten", "3 Stunden", a whole day as one change a day. */
export function intervalWords(minutes: number): string {
  if (minutes >= 1440) return t("sched.words.day");
  return minutes >= 60 && minutes % 60 === 0 ? t("sched.words.h", { n: minutes / 60 }) : t("sched.words.min", { n: minutes });
}

/** The interval as the start of a sentence: "Alle 20 Minuten", a whole day as "Einmal am Tag" (never "Alle einem Wechsel am Tag"). */
export function everyWords(minutes: number): string {
  return minutes >= 1440 ? t("sched.words.daily") : t("sched.words.every", { x: intervalWords(minutes) });
}
