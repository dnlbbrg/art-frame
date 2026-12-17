#!/usr/bin/env node
/**
 * Copy check for every German string the user reads. Fails on
 *   1. ae, oe or ue written for ä, ö, ü ("Waehlen", "Groesse", "Zurueck"),
 *   2. a dash used as punctuation (en or em dash anywhere, or a hyphen with a space around it),
 *   3. a comma next to "und" (", und" or "und,"),
 *   4. English left in German ("Upload failed", "Bild for the frame"),
 *   5. a synonym the glossary replaced ("Tageskontingent" for "Abrufbudget", src/i18n/glossary.md), in the panel only.
 * Sources: src/i18n/de.json, the integration's translations/de.json, the `de` dictionaries of the
 * view strings.ts files (`const de = {...}`, `const DE = {...}` and `STRINGS = { key: [de, en] }`)
 * and inline pairs `{ de: "...", en: "..." }` anywhere under src.
 * Run: node scripts/check-copy.mjs (the pre-commit hook runs it).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const frontend = resolve(here, "..");
const repo = resolve(frontend, "..");

/** Real German words that hold ae, oe or ue without an umlaut (stems, matched inside words). */
const UMLAUT_OK = [
  "uell", // aktuell, manuell, eventuell, virtuell, individuell, Duell
  "uenz", // Frequenz, Sequenz, Konsequenz
  "uent", // konsequent, frequent
  "ueur", // Masseur
  "bluetooth",
  "israel",
  "michael",
  "aero",
  "poet",
  "koeff",
  "oboe",
  "statue",
  "zuerst", // zu + erst
  "zuende",
  "zueinander",
  "dazuerst",
  "hinzuerfass",
];
/** Function words and UI words of English that never stand in German copy. */
const ENGLISH = new Set(
  "the and with your you please click tap failed loading error of to is are this that from for on settings save cancel delete done retry back next frame frames picture pictures image images schedule schedules library wall".split(
    " ",
  ),
);
/** Names that stay as they are in German copy. */
const NAMES = /SwitchBot AI Art Frames?|Art Frame Studio|Art Frames?|Home Assistant|SwitchBot|Spectra 6|E-Ink/g;

/** German synonyms of src/i18n/glossary.md ("Never use" column); the shared `term.*` keys carry the one word. */
export const FORBIDDEN_SYNONYMS = [
  "Ausfüllen",
  "Ganzes Bild",
  "Nur für eine Weile",
  "Keine Rahmen gefunden",
  "Tageskontingent",
  "Tagesbudget",
  "Kontingent",
  "von der Cloud gemeldet",
  "Status vor",
  "Status gerade",
  "Stand vor",
  // a user's change is saved (Speichern); Sichern is the backup of the frames' pictures only
  "Nicht gesichert",
  "Sichern ging nicht",
  "Änderungen sichern",
  "Ungesichert",
  "Sichert …",
];

const unescape = (raw) => JSON.parse(`"${raw}"`);
const STR = String.raw`"((?:[^"\\]|\\.)*)"`;

/** German strings of one TypeScript module: [{ key, text }]. */
export function germanOfModule(source) {
  const out = [];
  // `const de: Record<string, string> = { ... };` and `export const DE ...`, up to the closing brace at column 0
  for (const m of source.matchAll(/(?:export )?const (?:de|DE)\b[^=]*=\s*\{([\s\S]*?)\n\};/g)) {
    for (const p of m[1].matchAll(new RegExp(String.raw`(?:"([^"]+)"|([\w$]+))\s*:\s*` + STR, "g"))) out.push({ key: p[1] ?? p[2], text: unescape(p[3]) });
  }
  // `STRINGS: Record<string, [de: string, en: string]> = { "key": ["de", "en"], ... }`
  for (const p of source.matchAll(new RegExp(String.raw`"([^"]+)"\s*:\s*\[\s*` + STR + String.raw`\s*,\s*` + STR + String.raw`\s*,?\s*\]`, "g"))) {
    out.push({ key: p[1], text: unescape(p[2]) });
  }
  // inline `{ de: "...", en: "..." }`
  for (const p of source.matchAll(new RegExp(String.raw`\bde:\s*` + STR + String.raw`\s*,\s*en:\s*` + STR, "g"))) out.push({ key: "de", text: unescape(p[1]) });
  return out;
}

/** Every string leaf of a JSON object, with its dotted key. */
export function leaves(obj, prefix = "") {
  if (typeof obj === "string") return [{ key: prefix, text: obj }];
  if (!obj || typeof obj !== "object") return [];
  return Object.entries(obj).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}

/** The problems of one German string, as short reasons. */
export function problems(text) {
  const found = [];
  // placeholders, markdown links and URLs are not copy; a placeholder stands in as a figure ("{f}-Fache")
  const copy = text
    .replace(/\{[^}]*\}/g, "0")
    .replace(/\]\([^)]*\)/g, "]")
    .replace(/https?:\/\/\S+/g, " ");
  for (const word of copy.match(/[A-Za-zÄÖÜäöüß]+/g) ?? []) {
    const w = word.toLowerCase();
    for (const m of w.matchAll(/(?<![aeiouäöüq])(ae|oe|ue)/g)) {
      if (UMLAUT_OK.some((ok) => w.includes(ok))) continue;
      found.push(`"${m[1]}" for an umlaut in "${word}"`);
      break;
    }
  }
  if (/[–—]/.test(copy)) found.push("en or em dash");
  // a hyphen between spaces inside a line; "- " at the start of a line is a markdown list item
  if (/\S[ \t]+-[ \t]*(\S|$)/m.test(copy)) found.push("hyphen used as a dash");
  if (/,\s*und\b|\bund\s*,/i.test(copy)) found.push('comma next to "und"');
  const english = (copy.replace(NAMES, " ").match(/[A-Za-z]+/g) ?? []).filter((w) => ENGLISH.has(w.toLowerCase()));
  if (english.length) found.push(`English: ${[...new Set(english)].join(", ")}`);
  return found;
}

/** Glossary synonyms in one panel string (the integration's own translations follow Home Assistant's wording). */
function synonyms(text) {
  return FORBIDDEN_SYNONYMS.filter((word) => text.includes(word)).map((word) => `glossary synonym "${word}"`);
}

function tsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tsFiles(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : []));
}

/** All German strings of the repository: [{ file, key, text }]. */
export function germanStrings() {
  const out = [];
  for (const file of [join(frontend, "src/i18n/de.json"), join(repo, "custom_components/artframe_studio/translations/de.json")]) {
    for (const l of leaves(JSON.parse(readFileSync(file, "utf8")))) out.push({ file: relative(repo, file), ...l });
  }
  for (const file of tsFiles(join(frontend, "src"))) {
    for (const s of germanOfModule(readFileSync(file, "utf8"))) out.push({ file: relative(repo, file), ...s });
  }
  return out;
}

export function checkCopy(strings) {
  return strings.flatMap((s) =>
    [...problems(s.text), ...(s.file.startsWith("frontend/src/") || s.file === "planted.json" ? synonyms(s.text) : [])].map((p) => `${s.file} ${s.key}: ${p}: ${JSON.stringify(s.text)}`),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const strings = germanStrings();
  const fails = checkCopy(strings);
  console.log(`check-copy: ${strings.length} German strings, ${fails.length} problems`);
  for (const f of fails) console.log(`  ${f}`);
  process.exit(fails.length ? 1 : 0);
}
