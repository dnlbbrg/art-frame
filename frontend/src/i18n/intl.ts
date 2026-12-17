/**
 * Intl formatters, made once per locale and options. Building one costs about 45 µs (a date
 * formatter), and a page formats hundreds of times: a frame's next change, every ticket, every
 * weekday of a month. The formatters hold no state, so sharing them is safe.
 */
const made = new Map<string, unknown>();

function shared<T>(kind: string, locales: string | string[], options: object | undefined, make: () => T): T {
  const key = `${kind}|${locales}|${options ? JSON.stringify(options) : ""}`;
  let formatter = made.get(key) as T | undefined;
  if (!formatter) {
    formatter = make();
    made.set(key, formatter);
  }
  return formatter;
}

export const dateFormat = (locales: string | string[], options?: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => shared("date", locales, options, () => new Intl.DateTimeFormat(locales, options));

export const numberFormat = (locales: string | string[], options?: Intl.NumberFormatOptions): Intl.NumberFormat => shared("number", locales, options, () => new Intl.NumberFormat(locales, options));

export const pluralRules = (locales: string | string[], options?: Intl.PluralRulesOptions): Intl.PluralRules => shared("plural", locales, options, () => new Intl.PluralRules(locales, options));

export const listFormat = (locales: string | string[], options?: Intl.ListFormatOptions): Intl.ListFormat => shared("list", locales, options, () => new Intl.ListFormat(locales, options));
