/**
 * Copy of the Bildstudio's load error, German first; importing this module registers it in the
 * shared dictionaries (the rest of the studio's copy lives in `strings`).
 */
import { dictionaries } from "../i18n";

const STRINGS: Record<string, [de: string, en: string]> = {
  "studio.loadFailed": ["Die gespeicherte Bearbeitung ließ sich nicht laden", "The saved edit could not be loaded"],
  "studio.loadFailedText": [
    "Damit nichts überschrieben wird, bleibt das Bildstudio zu. Prüfe die Verbindung und versuche es noch einmal.",
    "So that nothing gets overwritten, the studio stays closed. Check the connection and try again.",
  ],
};

for (const [key, [de, en]] of Object.entries(STRINGS)) {
  dictionaries.de[key] = de;
  dictionaries.en[key] = en;
}
