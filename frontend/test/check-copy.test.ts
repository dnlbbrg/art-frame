import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { checkCopy, germanOfModule, germanStrings, leaves, problems } from "../scripts/check-copy.mjs";

type Entry = { file: string; key: string; text: string };

describe("check-copy", () => {
  it("passes every German string in the repository", () => {
    const all = germanStrings() as Entry[];
    expect(all.length).toBeGreaterThan(1000);
    expect(checkCopy(all)).toEqual([]);
  });

  it("the digital border is not called Passepartout: the word is kept for the Gen 1 mat board", () => {
    const all = germanStrings() as Entry[];
    const physical = all.filter((e) => /Passepartout/.test(e.text) && /^frames\.mat\b/.test(e.key));
    expect(physical.length).toBeGreaterThan(0);
    expect(all.filter((e) => /Passepartout/.test(e.text) && !/^frames\.mat\b/.test(e.key)).map((e) => `${e.file} ${e.key}`)).toEqual([]);
  });

  it.each([
    ["ae for ä", "Bild waehlen", /"ae" for an umlaut in "waehlen"/],
    ["oe for ö", "Groesse anpassen", /"oe" for an umlaut in "Groesse"/],
    ["ue for ü", "Zurueck zur Wand", /"ue" for an umlaut in "Zurueck"/],
    ["en dash", "Gesendet – wartet auf den Rahmen", /en or em dash/],
    ["em dash", "Gesendet—fertig", /en or em dash/],
    ["spaced hyphen", "Büro - links", /hyphen used as a dash/],
    ["comma before und", "Bilder, und Alben", /comma next to "und"/],
    ["comma after und", "Bilder und, Alben", /comma next to "und"/],
    ["glossary synonym", "Dein Tageskontingent ist aufgebraucht", /glossary synonym "Tageskontingent"/],
    ["English sentence", "Upload failed", /English: failed/],
    ["English inside German", "Bild for the frame", /English: for, the, frame/],
  ])("fails on a planted %s", (_name, text, reason) => {
    const out = checkCopy([{ file: "planted.json", key: "k", text }]) as string[];
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(reason);
  });

  it.each([
    "Aktuell, manuell, eventuell",
    "Neue Quelle, Feuer, Steuer, Dauer, Ruhe, Schuhe",
    "Sequenz und Bluetooth",
    "SwitchBot-App öffnen und Token einfügen",
    "Vergrößert auf das {f}-Fache.",
    "Art Frames zeigt es auf dem Art Frame Studio in Home Assistant.",
    "Häufige Ursachen:\n- Der Rahmen ist aus.\n- Die Cloud ist aus.",
    "[Anleitung]({token_help_url}) unter https://example.com/a-b",
  ])("accepts real German: %s", (text) => {
    expect(problems(text)).toEqual([]);
  });

  it("reads the three shapes of view strings and nested JSON", () => {
    const src = [
      'const de: Record<string, string> = {\n  "a.b": "Wählen",\n  name: "Bildstudio",\n};',
      'const en: Record<string, string> = {\n  "a.b": "Pick",\n};',
      'const STRINGS: Record<string, [de: string, en: string]> = {\n  "c": ["Später", "Later"],\n  "d": [\n    "Sichert \\u2026",\n    "Saving …",\n  ],\n};',
      'const name = { de: "Flur", en: "Hall" };',
    ].join("\n");
    expect(germanOfModule(src)).toEqual([
      { key: "a.b", text: "Wählen" },
      { key: "name", text: "Bildstudio" },
      { key: "c", text: "Später" },
      { key: "d", text: "Sichert …" },
      { key: "de", text: "Flur" },
    ]);
    expect(leaves({ a: { b: "x", c: ["y"] } })).toEqual([
      { key: "a.b", text: "x" },
      { key: "a.c.0", text: "y" },
    ]);
  });
});
