/**
 * Port of `span()` from the battery copy model (tests/battery_copy_text.py): durations in
 * days round outward (low end down, high end up), each end in its own unit. The shared
 * vector file tests/fixtures/battery_copy_vectors.json pins both ports to the same text.
 */

const NB = " ";
const MONTH_DAYS = 30.44;

type Lang = "de" | "en";

function unit(days: number): [number, [string, string], [string, string]] {
  if (days < 14) return [1, ["Tag", "Tage"], ["day", "days"]];
  if (days < 56) return [7, ["Woche", "Wochen"], ["week", "weeks"]];
  if (days < 730) return [MONTH_DAYS, ["Monat", "Monate"], ["month", "months"]];
  return [365, ["Jahr", "Jahre"], ["year", "years"]];
}

function amount(days: number, lang: Lang, up: boolean): [number, string, number] {
  const [size, de, en] = unit(days);
  const n = Math.max(1, up ? Math.ceil(days / size - 1e-9) : Math.floor(days / size + 1e-9));
  const names = lang === "de" ? de : en;
  return [n, names[n !== 1 ? 1 : 0], size];
}

/** '3 bis 4 Monate', '2 Wochen bis 5 Monate', 'etwa 3 Monate', 'mindestens 3 Monate'. */
export function span(low: number, high: number | null, lang: Lang): string {
  const [lo, loName, loSize] = amount(low, lang, false);
  if (high === null) return `${lang === "de" ? "mindestens" : "at least"} ${lo}${NB}${loName}`;
  const [hi, hiName, hiSize] = amount(high, lang, true);
  const link = lang === "de" ? "bis" : "to";
  if (hiSize !== loSize) return `${lo}${NB}${loName} ${link} ${hi}${NB}${hiName}`;
  if (hi <= lo) return `${lang === "de" ? "etwa" : "about"} ${lo}${NB}${loName}`;
  return `${lo} ${link} ${hi}${NB}${hiName}`;
}
