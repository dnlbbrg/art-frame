/**
 * Copy of "Pausieren, wenn niemand zu Hause ist": the switch in the frame settings, the sheet "Wer zählt?" and the
 * frame page's state line. `nobody.reason` and `nobody.until` (the Diashows list) live in `sleep-strings.ts`.
 * German first, du; importing this module registers the strings in the shared dictionaries (same keys in both languages).
 */
import { dictionaries } from "../../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "nobody.switch": ["Pausieren, wenn niemand zu Hause ist", "Pause when nobody is home"],
  "nobody.helper": [
    "Der Rahmen behält sein Bild und wird nicht geweckt. Sobald jemand heimkommt, geht es weiter.",
    "The frame keeps its picture and is not woken. As soon as someone comes home it carries on.",
  ],
  "nobody.who": ["Zählt: {who}.", "Counts: {who}."],
  "nobody.whoAll": ["alle Personen", "every person"],
  "nobody.change": ["Ändern", "Change"],
  "nobody.sheet": ["Wer zählt?", "Who counts?"],
  "nobody.sheetNote": ["Gilt für alle Rahmen, die bei Niemand zu Hause pausieren.", "Applies to every frame that pauses when nobody is home."],
  "nobody.done": ["Fertig", "Done"],
  "nobody.noTracker": ["Home Assistant kennt noch keine Person mit Standort.", "Home Assistant knows no person with a location yet."],
  "nobody.personsLink": ["Personen in Home Assistant", "Persons in Home Assistant"],
  "nobody.skipped.one": ["In den letzten 30 Tagen {n} Wechsel ausgelassen.", "{n} change skipped in the last 30 days."],
  "nobody.skipped.other": ["In den letzten 30 Tagen {n} Wechsel ausgelassen.", "{n} changes skipped in the last 30 days."],
  "nobody.state": ["Niemand zu Hause. Der Rahmen pausiert, bis jemand heimkommt.", "Nobody home. The frame pauses until someone comes home."],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}
