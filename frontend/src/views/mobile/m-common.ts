/** String registration for views that carry their own German and English text. */
import { dictionaries } from "../../i18n";

/** Register `key: [German, English]` pairs; a view module calls this once at import. */
export function registerStrings(entries: Record<string, [de: string, en: string]>): void {
  for (const [key, [de, en]] of Object.entries(entries)) {
    dictionaries.de[key] = de;
    dictionaries.en[key] = en;
  }
}
