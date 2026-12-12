/**
 * Two languages, German and English. English is the fallback. Language follows
 * `hass.locale.language` ("de*" is German, everything else English); there is no own switch.
 */
import type { ReactiveController, ReactiveControllerHost } from "lit";
import de from "./de.json";
import en from "./en.json";

export type Lang = "de" | "en";
export type Params = Record<string, string | number>;

export const dictionaries: Record<Lang, Record<string, string>> = { de, en };

/**
 * Gap between a number and its unit. The no-break space (see GROUP): U+202F
 * renders about 1.7 px wide in the fallback font, so "1,5MB" read as stuck together.
 */
export const UNIT_GAP = "\u00a0";
/**
 * German thousands gap, the same character as UNIT_GAP. Not U+202F: faces in the font stack without U+202F fall back to one that
 * draws it about 1.7 px wide at 16 px, so "1 840" read as "1840". The no-break space stays visible
 * (about 3.4 px) and still never breaks a number across lines.
 */
const GROUP = "\u00a0";

/**
 * One shared glossary term (`term.*` in de.json and en.json, src/i18n/glossary.md) for a view's own string table, so
 * "Gespeichert" or "Speichern" is written once for every view.
 */
export function term(lang: Lang, key: `term.${string}`): string {
  return dictionaries[lang][key] ?? key;
}

let current: Lang = "en";
let timeFormat: "12" | "24" | "auto" = "auto";
const listeners = new Set<() => void>();

export function resolveLanguage(code: string | undefined | null): Lang {
  return code && code.toLowerCase().startsWith("de") ? "de" : "en";
}

export function currentLanguage(): Lang {
  return current;
}

export function setLanguage(code: string | undefined | null, hourFormat?: string): void {
  const next = resolveLanguage(code);
  const nextFormat = hourFormat === "12" || hourFormat === "24" ? hourFormat : "auto";
  if (next === current && nextFormat === timeFormat) return;
  const changed = next !== current;
  current = next;
  timeFormat = nextFormat;
  if (changed || listeners.size) for (const fn of [...listeners]) fn();
}

export function onLanguageChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function interpolate(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/**
 * Translate a key. When `params.n` is a number and `key.one`/`key.other` exist, the plural form
 * for the current language is used. Unknown keys fall back to English, then to the key itself.
 */
export function t(key: string, params?: Params): string {
  let k = key;
  if (typeof params?.n === "number") {
    const form = new Intl.PluralRules(current).select(params.n);
    const plural = `${key}.${form === "one" ? "one" : "other"}`;
    if (plural in dictionaries[current] || plural in dictionaries.en) k = plural;
  }
  const raw = dictionaries[current][k] ?? dictionaries.en[k] ?? key;
  return interpolate(raw, params);
}

/** Lit controller: re-renders the host when the language changes. */
export class LocalizeController implements ReactiveController {
  private off?: () => void;
  constructor(private readonly host: ReactiveControllerHost) {
    host.addController(this);
  }
  hostConnected(): void {
    this.off = onLanguageChange(() => this.host.requestUpdate());
  }
  hostDisconnected(): void {
    this.off?.();
  }
}

/* ------------------------------------------------------------------ formatting */

/**
 * Locale number. German groups thousands with a no-break space ("1 840") instead of the Intl period, which reads like a decimal point next to times and sizes.
 */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  const parts = new Intl.NumberFormat(current, options).formatToParts(value);
  return parts.map((p) => (p.type === "group" && current === "de" ? GROUP : p.value)).join("");
}

/** German `52 %` with a no-break space (DIN 5008), English `52%` without one. */
export function formatPercent(percent: number): string {
  return `${formatNumber(Math.round(percent))}${current === "de" ? UNIT_GAP : ""}%`;
}

/** `23 s` with a no-break space. */
export function formatSeconds(seconds: number): string {
  return `${formatNumber(Math.round(seconds))}${UNIT_GAP}s`;
}

/** Clock time, 24 h for German unless HA says otherwise. */
export function formatClock(date: Date | string | number): string {
  const d = date instanceof Date ? date : new Date(date);
  const hour12 = timeFormat === "auto" ? current === "en" : timeFormat === "12";
  return new Intl.DateTimeFormat(current, { hour: "numeric", minute: "2-digit", hour12 }).format(d);
}

/** Timer figure `0:23`, `12:40`, `1:02:09`. */
export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number): string => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Time left until local midnight as `9:41` (hours and minutes), the countdown to a new request budget day. */
export function untilMidnight(now: Date = new Date()): string {
  const left = 1440 - (now.getHours() * 60 + now.getMinutes());
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** The one reason line for a used-up budget, with its live countdown. */
export function budgetExhaustedText(now: Date = new Date()): string {
  return t("banner.exhausted", { time: untilMidnight(now) });
}

/** Age text such as `47 Min.`, `3 Std.`, `2 Tg.`. */
export function formatAge(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return t("ago.now");
  if (min < 60) return t("ago.minutes", { n: min });
  const h = Math.floor(min / 60);
  if (h < 48) return t("ago.hours", { n: h });
  return t("ago.days", { n: Math.floor(h / 24) });
}

/** Pick the display name of something that is either a string or a per-language record. */
export function localName(name: string | Record<string, string>): string {
  if (typeof name === "string") return name;
  return name[current] ?? name.en ?? Object.values(name)[0] ?? "";
}
