/**
 * Copy under the battery chart that counts something, German first; importing this module registers it in the shared
 * dictionaries (same keys in both languages, a count of one in the singular).
 */
import { dictionaries } from "../../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "frames.bat.basisRule.one": ["Grundlage {n}\u00a0Tag", "Based on {n}\u00a0day"],
  "frames.bat.basisRule.other": ["Grundlage {n}\u00a0Tage", "Based on {n}\u00a0days"],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}
