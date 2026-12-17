// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { html, render } from "lit";
import { describe, expect, it } from "vitest";
import { AfThemeHint, withCode } from "../src/components/af-theme-hint";
import de from "../src/i18n/de.json";
import en from "../src/i18n/en.json";
import { activeTheme, answerHint, hintAnswered, shouldShowThemeHint, themeLoaded, THEME_HINT_KEY, THEME_NAME } from "../src/data/theme-hint";

const memory = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as Storage;
};

describe("theme hint", () => {
  const base = { mock: false, search: "", answered: false };

  it("shows inside HA while another theme is active", () => {
    expect(shouldShowThemeHint({ ...base, hass: { themes: { theme: "default" } } })).toBe(true);
    expect(shouldShowThemeHint({ ...base, hass: { themes: { theme: "default" }, selectedTheme: { theme: THEME_NAME } } })).toBe(false);
    expect(shouldShowThemeHint({ ...base, hass: { themes: { theme: THEME_NAME } } })).toBe(false);
  });

  it("the user's own choice wins over the instance default", () => {
    expect(activeTheme({ themes: { theme: THEME_NAME }, selectedTheme: { theme: "default" } })).toBe("default");
  });

  it("stays away once answered, and in mock mode unless ?ha=default", () => {
    expect(shouldShowThemeHint({ ...base, answered: true, hass: { themes: { theme: "default" } } })).toBe(false);
    expect(shouldShowThemeHint({ ...base, mock: true, hass: { themes: {} } })).toBe(false);
    expect(shouldShowThemeHint({ ...base, mock: true, search: "?ha=default", hass: { themes: {} } })).toBe(true);
    expect(shouldShowThemeHint({ ...base, hass: undefined })).toBe(false);
  });

  it("remembers the answer", () => {
    const s = memory();
    expect(hintAnswered(s)).toBe(false);
    answerHint(s, "later");
    expect(s.getItem(THEME_HINT_KEY)).toBe("later");
    expect(hintAnswered(s)).toBe(true);
  });

  it("knows when HA has already loaded the theme", () => {
    expect(themeLoaded({ themes: { themes: { [THEME_NAME]: {} } } })).toBe(true);
    expect(themeLoaded({ themes: { themes: {} } })).toBe(false);
  });

  it("ships the theme file with light and dark modes and no blue", () => {
    const yaml = readFileSync(join(__dirname, "../../custom_components/artframe_studio/themes/artframe_studio.yaml"), "utf8");
    expect(yaml).toMatch(/^Art Frame Studio:/m);
    expect(yaml).toMatch(/modes:\s*\n\s*light:/);
    expect(yaml).toMatch(/\n\s*dark:/);
    expect(yaml).not.toMatch(/#009ac7|#03a9f4/i);
  });
});

describe("theme hint steps (code chips)", () => {
  const snippets = (text: string) => {
    const host = document.createElement("div");
    render(html`${withCode(text)}`, host);
    return host;
  };

  for (const [lang, dict] of [
    ["de", de],
    ["en", en],
  ] as const) {
    it(`keeps the period after the last chip with the chip (${lang})`, () => {
      const host = snippets(dict["theme.stepFile"]);
      const chips = [...host.querySelectorAll(".snip")];
      const last = chips.at(-1);
      expect(last?.querySelector("code")?.textContent).toMatch(/^themes: !include_dir_merge_named themes$|^frontend:$/);
      // the sentence ends inside a chip box: no lone "." can wrap onto its own line
      const tail = [...host.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent ?? "")
        .join("")
        .trimEnd();
      expect(tail.endsWith(".")).toBe(false);
      expect(host.textContent?.trimEnd().endsWith(".")).toBe(true);
      expect(host.textContent).not.toContain("`");
    });
  }

  it("moves every kind of trailing punctuation into the chip box, and nothing else", () => {
    const host = snippets("Datei `a.yaml`, dann `b:`; dann `c` und `d`!");
    expect([...host.querySelectorAll(".snip")].map((s) => s.textContent)).toEqual(["a.yaml,", "b:;", "c", "d!"]);
    expect(host.textContent).toBe("Datei a.yaml, dann b:; dann c und d!");
  });

  it("keeps text without snippets as it is", () => {
    const host = snippets("Nur Text.");
    expect(host.querySelector(".snip")).toBeNull();
    expect(host.textContent).toBe("Nur Text.");
  });

  it("sets the chip box inline-block and lets the code inside wrap", () => {
    const css = [AfThemeHint.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("\n");
    expect(css).toMatch(/\.snip \{[^}]*display: inline-block[^}]*max-width: 100%/);
    expect(css).toMatch(/code \{[^}]*overflow-wrap: anywhere/);
  });
});
