// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { caps, comboHtml, keycapStyles, keyOs } from "../src/components/keycaps";
import { shortcutGroups } from "../src/components/af-dialog-shortcuts";

const texts = (ids: string[], os: "mac" | "pc"): string[] => caps(ids, os).map((c) => c.text);

afterEach(() => setLanguage("de"));

describe("keycap grammar", () => {
  it("orders Mac modifiers as Apple does: option, shift, command, then the key", () => {
    expect(texts(["mod", "shift", "alt", "Z"], "mac")).toEqual(["⌥", "⇧", "⌘", "Z"]);
    expect(texts(["shift", "mod", "enter"], "mac")).toEqual(["⇧", "⌘", "↩"]);
    expect(texts(["esc"], "mac")).toEqual(["esc"]);
  });

  it("names the keys elsewhere as printed, Strg before Alt before Umschalt", () => {
    setLanguage("de");
    expect(texts(["shift", "alt", "mod", "S"], "pc")).toEqual(["Strg", "Alt", "Umschalt", "S"]);
    expect(texts(["mod", "enter"], "pc")).toEqual(["Strg", "Enter"]);
    expect(texts(["esc"], "pc")).toEqual(["Esc"]);
    setLanguage("en");
    expect(texts(["shift", "mod", "Z"], "pc")).toEqual(["Ctrl", "Shift", "Z"]);
  });

  it("gives every key its own cap and marks words, never arrows", () => {
    expect(caps(["←", "↑", "↓", "→"], "pc").map((c) => c.word)).toEqual([false, false, false, false]);
    setLanguage("de");
    expect(caps(["mod", "R"], "pc").map((c) => c.word)).toEqual([true, false]);
    expect(caps(["esc"], "mac")[0]!.word).toBe(true);
  });

  it("draws zero as a plain zero cap, never with a slash that reads as the letter ø", () => {
    const zero = comboHtml(["0"], "mac");
    expect(zero).toContain(">0</kbd>");
    expect(zero).not.toContain("kc-zero");
    expect(keycapStyles.cssText).not.toContain("kc-zero");
    expect(keycapStyles.cssText).not.toMatch(/rotate\(/);
  });

  it("speaks the glyphs in the panel language", () => {
    setLanguage("de");
    expect(caps(["mod", "shift", "alt"], "mac").map((c) => c.aria)).toEqual(["Wahl", "Umschalt", "Befehl"]);
    expect(caps(["0"], "pc")[0]!.aria).toBe("Null");
    setLanguage("en");
    expect(caps(["mod"], "mac")[0]!.aria).toBe("Command");
  });

  it("escapes key text in markup and has no plus signs between caps", () => {
    const html = comboHtml(["shift", "mod", "<"], "mac");
    expect(html).toContain("&#60;");
    expect(html).not.toMatch(/<\/kbd>\s*\+/);
    expect(html.match(/<kbd/g)).toHaveLength(3);
  });

  it("detects the platform", () => {
    expect(keyOs("MacIntel")).toBe("mac");
    expect(keyOs("iPhone")).toBe("mac");
    expect(keyOs("Win32")).toBe("pc");
    expect(keyOs("Linux x86_64")).toBe("pc");
  });
});

describe("panel shortcut overview", () => {
  it("groups the shell keys by task, one section key per row", () => {
    setLanguage("de");
    const g = shortcutGroups();
    expect(g.map((x) => x.title)).toEqual(["Allgemein", "Bereich wechseln", "Auf der Seite"]);
    expect(g[1]!.rows.map((r) => r.keys)).toEqual([["1"], ["2"], ["3"], ["4"], ["5"]]);
    expect(g[1]!.rows.map((r) => r.label)).toEqual(["Wand", "Rahmen", "Bibliothek", "Diashows", "Aktivität"]);
    expect(g[0]!.rows.map((r) => r.keys)).toEqual([["?"], ["esc"], ["U"]]);
    expect(g[2]!.rows.map((r) => r.keys)).toEqual([["/"], ["E"], ["F"]]);
    for (const row of g.flatMap((x) => x.rows)) expect(row.label).not.toMatch(/[–—]/);
  });

  it("names every group in English too", () => {
    setLanguage("en");
    expect(shortcutGroups().map((x) => x.title)).toEqual(["General", "Switch section", "On the page"]);
  });
});
