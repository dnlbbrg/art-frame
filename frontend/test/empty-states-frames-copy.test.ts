import { describe, expect, it } from "vitest";
import { DE, EN } from "../src/views/frames/strings";

const ids = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

/** One entry per state: the keys the owning view reads, with their placeholders. */
const STATES: Record<string, Record<string, string[]>> = {
  B1: {
    "frames.empty.title": [],
    "frames.empty.text": [],
    "frames.empty.lead": [],
    "frames.empty.cause1": [],
    "frames.empty.cause2": [],
    "frames.empty.cause3": [],
    "frames.empty.action": [],
    "frames.empty.actionOpen": [],
    "frames.empty.nonAdmin": [],
  },
  B2: { "frames.allOffline.title": [], "frames.allOffline.text": ["count", "time"], "frames.allOffline.action": [] },
  B3: { "frames.notice.offline": ["time"], "frames.notice.offline.action": [] },
  B4: { "frames.noImage.title": [], "frames.noImage.text": ["frame"], "frames.noImage.slots": ["max"], "frames.noImage.history": ["frame"], "frames.noImage.action": [] },
  B5: { "frame.mayLag.text": [], "frame.mayLag.action": [] },
  B6: { "frames.notice.slideshow": [] },
  B7: { "frames.missing.title": [], "frames.missing.text": [], "frames.missing.back": [] },
  B8: { "frames.history.empty": [] },
  B9: { "frames.history.onTicket": [] },
  B10: { "frames.album.connect.text": [], "frames.album.connect.action": [] },
  B11: { "frames.album.lost.title": [], "frames.album.lost.text": [], "frames.album.lost.action": [] },
  B12: { "frames.album.unavailable": [], "frames.album.unavailable.text": [], "frames.album.unavailable.action": [] },
  B14: { "frames.album.full.title": [], "frames.album.full.text": [], "frames.album.full.action": [] },
  B15: { "frames.album.gen1": [] },
  B16: { "frames.tray.emptyText": [], "frames.tray.empty.action": [] },
  B17: { "frames.tray.failed.title": [], "frames.tray.failed.text": [], "frames.tray.failed.action": [] },
  B18: { "picker.empty.library.title": [], "picker.empty.library.text": ["frame"], "picker.empty.library.action": [] },
  B19: { "picker.empty.album.title": ["album"], "picker.empty.album.text": [], "picker.empty.album.action": [] },
  B20: { "frames.picker.empty.title": ["query"], "frames.picker.empty.text": [], "frames.picker.empty.action": [] },
  B24: { "frames.head.noSchedule.text": ["count"], "frames.next.create": [] },
  G1: { "activity.empty.title": [], "activity.empty.text": [], "activity.empty.action": [] },
  G2: { "activity.noMatch.failed.title": [], "activity.noMatch.failed.text": ["count"], "activity.reset": [] },
  G3: { "activity.noMatch.title": [], "activity.noMatch.text": ["frame"], "activity.reset": [] },
  BAT: { "frames.bat.whatIf.title": [], "frames.bat.whatIf.now": [], "frames.bat.whatIf.set": [], "frames.bat.whatIf.bounds": ["name"], "frames.bat.whatIf.boundsShort": [] },
};

/** Wording, names and numbers as placeholders. [de, en] */
const N = " ";
const WORDING: Record<string, [string, string]> = {
  "frames.empty.title": ["Noch keine Rahmen", "No frames yet"],
  "frames.empty.text": ["Dein SwitchBot-Konto ist verbunden, meldet aber keinen Rahmen.", "Your SwitchBot account is connected but reports no frame."],
  "frames.empty.lead": ["Prüfe in der SwitchBot-App:", "Check in the SwitchBot app:"],
  "frames.empty.cause1": ["Der Rahmen ist dort hinzugefügt.", "The frame is added there."],
  "frames.empty.cause2": ["Sein Cloud-Dienst ist in den Einstellungen des Rahmens an.", "Its cloud service is on in the frame's settings."],
  "frames.empty.cause3": ["Er gehört zu dem Konto, das du hier verbunden hast.", "It belongs to the account you connected here."],
  "frames.empty.action": ["Erneut suchen", "Search again"],
  "frames.empty.actionOpen": ["Integration öffnen", "Open the integration"],
  "frames.empty.nonAdmin": ["Ein Home-Assistant-Admin kann erneut suchen.", "A Home Assistant admin can search again."],
  "frames.allOffline.title": ["Kein Rahmen erreichbar", "No frame reachable"],
  "frames.allOffline.text": [
    `Seit {time} meldet sich keiner deiner {count}${N}Rahmen bei der SwitchBot-Cloud. Neue Bilder gehen trotzdem raus und erscheinen, sobald sich ein Rahmen meldet. Prüfe Strom und WLAN der Rahmen.`,
    `None of your {count}${N}frames has checked in with the SwitchBot cloud since {time}. New images still go out and appear as soon as a frame checks in. Check the frames' power and Wi-Fi.`,
  ],
  "frames.allOffline.action": ["Erneut prüfen", "Check again"],
  "frames.notice.offline": [
    `Seit {time} offline. Neue Bilder gehen trotzdem raus und erscheinen, sobald sich der Rahmen meldet.`,
    `Offline since {time}. New images still go out and appear as soon as the frame checks in.`,
  ],
  "frames.notice.offline.action": ["Erneut prüfen", "Check again"],
  "frames.noImage.title": ["Noch kein Bild gemeldet", "No image reported yet"],
  "frames.noImage.text": [
    "{frame} ist verbunden, die SwitchBot-Cloud kennt aber noch kein Bild auf ihm. Sobald du eines sendest, zeigt es sich hier im Rahmen.",
    "{frame} is connected, but the SwitchBot cloud does not know an image on it yet. As soon as you send one, it shows here in the frame.",
  ],
  "frames.noImage.slots": [`Noch kein Bild gespeichert. Jedes gesendete Bild belegt einen der {max}${N}Plätze.`, `No image stored yet. Every image you send takes one of the {max}${N}slots.`],
  "frames.noImage.history": [
    "Noch nichts an {frame} gesendet. Danach steht hier jeder Auftrag mit seiner Dauer.",
    "Nothing sent to {frame} yet. Afterwards every job shows here with how long it took.",
  ],
  "frames.noImage.action": ["Bild senden", "Send an image"],
  "frame.mayLag.text": [
    "Die Cloud hat dieses Bild gemeldet. Die eigene Diashow des Rahmens kann es seitdem gewechselt haben.",
    "The cloud reported this image. The frame's own slideshow may have changed it since.",
  ],
  "frame.mayLag.action": ["Erneut prüfen", "Check again"],
  "frames.notice.slideshow": [
    "Auf dem Rahmen läuft die eigene Diashow des Rahmens (aus der SwitchBot-App). Sie kann deine Bilder ersetzen. Schalte sie in der App aus, damit deine Bilder bleiben.",
    "The SwitchBot app's slideshow is running on this frame. It can replace your images. Turn it off in the app so your images stay.",
  ],
  "frames.missing.title": ["Diesen Rahmen gibt es nicht mehr", "This frame no longer exists"],
  "frames.missing.text": ["Er ist nicht mehr in deinem SwitchBot-Konto. Seine Bilder bleiben in deiner Bibliothek.", "It is no longer in your SwitchBot account. Its images stay in your library."],
  "frames.missing.back": ["Zu den Rahmen", "Go to the frames"],
  "frames.history.empty": [
    "Noch nichts an diesen Rahmen gesendet. Danach steht hier jeder Auftrag mit seiner Dauer.",
    "Nothing sent to this frame yet. Afterwards every job shows here with how long it took.",
  ],
  "frames.history.onTicket": ["Der erste Auftrag läuft oben. Sobald er fertig ist, steht er hier.", "The first job is running above. Once it is done, it shows here."],
  "frames.album.connect.text": [
    "Welche Bilder auf dem Rahmen liegen, siehst du nur mit dem SwitchBot-App-Konto. Senden geht auch ohne.",
    "You see which images are stored on the frame only with the SwitchBot app account. Sending works without it.",
  ],
  "frames.album.connect.action": ["App-Konto verbinden", "Connect the app account"],
  "frames.album.lost.title": ["Das SwitchBot-App-Konto ist abgemeldet", "The SwitchBot app account is signed out"],
  "frames.album.lost.text": ["Das Album ist pausiert, bis du dich neu anmeldest. Senden geht weiter.", "The album is paused until you sign in again. Sending still works."],
  "frames.album.lost.action": ["Neu anmelden", "Sign in again"],
  "frames.album.unavailable": ["Album gerade nicht abrufbar", "Album not available right now"],
  "frames.album.unavailable.text": ["Die SwitchBot-Cloud hat nicht geantwortet.", "The SwitchBot cloud did not answer."],
  "frames.album.unavailable.action": ["Erneut versuchen", "Try again"],
  "frames.album.full.title": ["Rahmen voll, es wird nichts gelöscht.", "Frame full, nothing gets deleted."],
  "frames.album.full.text": [
    "Ohne App-Konto kann Art Frame Studio kein Bild sichern und löscht deshalb keines. Verbinde das App-Konto oder entferne ein Bild in der SwitchBot-App.",
    "Without the app account Art Frame Studio cannot back up an image, so it deletes none. Connect the app account or remove an image in the SwitchBot app.",
  ],
  "frames.album.full.action": ["App-Konto verbinden", "Connect the app account"],
  "frames.album.gen1": [
    "Auf diesem Modell laufen neue Bilder nicht in der eigenen Diashow des Rahmens mit. Deine Diashows betrifft das nicht.",
    "On this model new images do not join the frame's own slideshow. Your slideshows are not affected.",
  ],
  "frames.tray.emptyText": [
    "Noch keine Bilder in der Bibliothek. Lade welche hoch, dann sendest du sie von hier an einen Rahmen.",
    "No images in the library yet. Upload some, then send them from here to a frame.",
  ],
  "frames.tray.empty.action": ["Bilder hochladen", "Upload images"],
  "frames.tray.failed.title": ["Bilder gerade nicht abrufbar", "Images not available right now"],
  "frames.tray.failed.text": ["Die Bibliothek hat nicht geantwortet. Deine Rahmen laufen weiter.", "The library did not answer. Your frames keep running."],
  "frames.tray.failed.action": ["Erneut versuchen", "Try again"],
  "picker.empty.library.title": ["Noch keine Bilder", "No images yet"],
  "picker.empty.library.text": ["Lade ein Bild hoch, dann sendest du es gleich hier an {frame}.", "Upload an image, then send it to {frame} right here."],
  "picker.empty.library.action": ["Bilder hochladen", "Upload images"],
  "picker.empty.album.title": ["Noch nichts in {album}", "Nothing in {album} yet"],
  "picker.empty.album.text": ["Was du hier hochlädst, kommt direkt in dieses Album.", "Whatever you upload here goes straight into this album."],
  "picker.empty.album.action": ["Bilder hochladen", "Upload images"],
  "frames.picker.empty.title": ["Kein Bild zu „{query}“", "No image matches “{query}”"],
  "frames.picker.empty.text": ["Prüfe die Schreibweise oder suche nach einem Teil des Titels.", "Check the spelling or search for part of the title."],
  "frames.picker.empty.action": ["Suche löschen", "Clear the search"],
  "frames.head.noSchedule.text": [
    `Alle {count}${N}Rahmen online. Keine Diashow läuft, jedes Bild bleibt, bis du es wechselst.`,
    `All {count}${N}frames online. No slideshow is running, every image stays until you change it.`,
  ],
  "frames.next.create": ["Diashow anlegen", "Create a slideshow"],
  "activity.empty.title": ["Noch keine Aufträge", "No jobs yet"],
  "activity.empty.text": [
    "Hier steht jedes Bild, das an einen Rahmen geht: wann, wohin und ob es angekommen ist.",
    "Every image that goes to a frame shows here: when, where to and whether it arrived.",
  ],
  "activity.empty.action": ["Zu den Rahmen", "Go to the frames"],
  "activity.noMatch.failed.title": ["Kein Auftrag ist fehlgeschlagen", "No job failed"],
  "activity.noMatch.failed.text": [`Alle {count}${N}Aufträge der letzten 7${N}Tage kamen an.`, `All {count}${N}jobs of the last 7${N}days arrived.`],
  "activity.noMatch.title": ["Keine Aufträge für diese Filter", "No jobs for these filters"],
  "activity.noMatch.text": [`An {frame} ging in den letzten 7${N}Tagen kein Bild.`, `No image went to {frame} in the last 7${N}days.`],
  "activity.reset": ["Filter zurücksetzen", "Reset the filters"],
};

function allTexts(): string[] {
  return Object.keys(WORDING).flatMap((k) => [DE[k]!, EN[k]!]);
}

describe("empty states frames copy", () => {
  for (const [id, keys] of Object.entries(STATES)) {
    it(`${id}: every key has de and en with the expected placeholders`, () => {
      for (const [key, want] of Object.entries(keys)) {
        expect(DE[key], `de ${key}`).toBeTruthy();
        expect(EN[key], `en ${key}`).toBeTruthy();
        expect(ids(DE[key]!), `de ${key}`).toEqual(want);
        expect(ids(EN[key]!), `en ${key}`).toEqual(want);
      }
    });
  }

  it("every state reads word for word as expected (de and en)", () => {
    for (const [key, [de, en]] of Object.entries(WORDING)) {
      expect(DE[key], `de ${key}`).toBe(de);
      expect(EN[key], `en ${key}`).toBe(en);
    }
  });

  it("G2 and G3: the action names the filters, not one filter", () => {
    expect(EN["activity.reset"]).toBe("Reset the filters");
    expect(DE["activity.reset"]).toBe("Filter zurücksetzen");
  });

  it("copy rules: a number or count never stands apart from its noun", () => {
    for (const text of allTexts()) {
      expect(text, text).not.toMatch(/(\d|\{(count|max)\}) \S/);
    }
  });

  it("copy rules: no comma next to und or and, no technical message", () => {
    for (const text of allTexts()) {
      expect(text, text).not.toMatch(/, (und|and) /);
      expect(text, text).not.toMatch(/\b(Fehler|error|exception|http|null|undefined|traceback)\b|\b[45]\d\d\b/i);
    }
  });

  it("copy rules: german keeps its real umlauts", () => {
    for (const key of Object.keys(WORDING)) {
      expect(DE[key]!, key).not.toMatch(/Pruef|laeuft|fuer |ueber|loesch|Plaetze|Auftraege|koennen|zurueck|hinzugefuegt|oeffnen/i);
    }
    expect(DE["frames.empty.cause1"]).toContain("hinzugefügt");
    expect(DE["frames.album.full.text"]).toContain("löscht");
    expect(DE["frames.noImage.slots"]).toContain("Plätze");
  });

  it("copy rules: no dash punctuation, no exclamation mark, no hard coded names or times", () => {
    for (const keys of Object.values(STATES)) {
      for (const key of Object.keys(keys)) {
        for (const text of [DE[key], EN[key]]) {
          expect(text!).not.toMatch(/[—–!]/);
          expect(text!).not.toMatch(/Flur|Sofa|13:58|Hallway/);
        }
      }
    }
  });
});
