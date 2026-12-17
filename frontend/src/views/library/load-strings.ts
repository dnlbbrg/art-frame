/** The copy of a library page that did not load. Importing this module registers it in the shared dictionaries. */
import { dictionaries } from "../../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "lib.moreError": ["Weitere Bilder ließen sich nicht laden", "More images could not be loaded"],
};
for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}
