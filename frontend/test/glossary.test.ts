import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { dictionaries } from "../src/i18n";
import "../src/editor/strings";
import "../src/views/frames/shows-strings";
import "../src/views/frames/strings";
import "../src/views/library/strings";
import "../src/views/schedules/strings";

/** Synonyms the glossary (src/i18n/glossary.md) replaced; none may come back in any screen's copy. */
const FORBIDDEN = [
  "Ausfüllen",
  "Ganzes Bild",
  "Whole image",
  "Nur für eine Weile",
  "Keine Rahmen gefunden",
  "No frames found",
  "Tageskontingent",
  "Tagesbudget",
  "daily budget",
  // the frame state vocabulary: one short form with a clock time, never these older phrasings
  "von der Cloud gemeldet",
  "Status vor",
  "Status gerade",
  "Stand vor",
  "Last reported by the cloud",
  "Status checked",
  // the vendor's slideshow always carries its full name ("die eigene Diashow des Rahmens"), never one that reads as ours
  "Diashow der SwitchBot",
  "Diashows aus der SwitchBot",
  "eigene Diashow kann",
  "Seine eigene Diashow",
  // a slideshow's times are Zeitpläne (one repeating time each), its interval is asked as "Wie oft?"
  "Zeitfenster",
  "Wechsel alle",
];

const SRC = join(__dirname, "../src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|json)$/.test(name) ? [path] : [];
  });
}

describe("glossary", () => {
  it("has no forbidden synonym anywhere in the panel source", () => {
    const hits: string[] = [];
    for (const path of files(SRC)) {
      const text = readFileSync(path, "utf8");
      for (const word of FORBIDDEN) if (text.includes(word)) hits.push(`${relative(SRC, path)}: ${word}`);
    }
    expect(hits).toEqual([]);
  });

  it("defines every shared term in both languages", () => {
    for (const key of ["term.fit.cover", "term.fit.contain", "term.temporary", "term.noFrames", "term.budget", "term.budgetExhausted"]) {
      expect(dictionaries.de[key], key).toBeTruthy();
      expect(dictionaries.en[key], key).toBeTruthy();
    }
    expect(dictionaries.de["term.fit.cover"]).toBe("Füllen");
    expect(dictionaries.de["term.fit.contain"]).toBe("Einpassen");
  });

  it("names the vendor's slideshow only as the frame's own: our rotation is the plain Diashow", () => {
    expect(dictionaries.de["shows.title"]).toBe("Diashow");
    expect(dictionaries.de["shows.sum.staticOwn"]).toContain("eigene Diashow des Rahmens");
    expect(dictionaries.de["shows.state.ownSlideshow"]).toContain("eigene Diashow des Rahmens");
  });

  it("writes percent like formatPercent does: a gap before the sign in German, none in English", () => {
    const spaced = /[\d}][ \u00a0]%/;
    const tight = /[\d}]%/;
    const entries = (lang: "de" | "en") => Object.entries(dictionaries[lang]);
    // every dictionary is loaded, or the two lists below are empty for the wrong reason
    for (const key of ["studio.cropDesc", "shows.cost.lessThanOne", "frames.bat.chargeNote", "lib.job.uploading", "sched.ed.battery"]) {
      expect(dictionaries.en[key], key).toMatch(tight);
      expect(dictionaries.de[key], key).toMatch(spaced);
    }
    expect(entries("en").filter(([, text]) => spaced.test(text))).toEqual([]);
    expect(entries("de").filter(([, text]) => tight.test(text))).toEqual([]);
  });
});
