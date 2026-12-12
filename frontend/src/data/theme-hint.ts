import type { HassLike } from "../api/contract";

/** The Home Assistant theme the integration ships (custom_components/artframe_studio/themes/artframe_studio.yaml). */
export const THEME_NAME = "Art Frame Studio";
export const THEME_HINT_KEY = "artframe-studio.theme-hint";

/** Theme the user sees: their own choice first, else the instance default. */
export function activeTheme(hass: HassLike | undefined): string | undefined {
  return hass?.selectedTheme?.theme || hass?.themes?.theme;
}

/** Home Assistant has loaded the Art Frame Studio theme (it is in themes/, the user only has to pick it). */
export function themeLoaded(hass: HassLike | undefined): boolean {
  return !!hass?.themes?.themes && THEME_NAME in hass.themes.themes;
}

/**
 * The one-time hint "Die Seitenleiste ist noch blau": shown inside Home Assistant
 * while another theme is active and the user has not answered it yet. In mock mode only on request
 * (`?ha=default`, the default HA theme reproduced for screenshots).
 */
export function shouldShowThemeHint(opts: { hass: HassLike | undefined; mock: boolean; search: string; answered: boolean }): boolean {
  if (opts.answered) return false;
  if (opts.mock) return new URLSearchParams(opts.search).get("ha") === "default";
  if (!opts.hass) return false;
  return activeTheme(opts.hass) !== THEME_NAME;
}

export function hintAnswered(storage: Pick<Storage, "getItem"> | undefined): boolean {
  try {
    return (storage?.getItem(THEME_HINT_KEY) ?? null) !== null;
  } catch {
    return false;
  }
}

export function answerHint(storage: Pick<Storage, "setItem"> | undefined, answer: "taken" | "later"): void {
  try {
    storage?.setItem(THEME_HINT_KEY, answer);
  } catch {
    // private mode: the hint comes back next time, nothing else breaks
  }
}
