// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { dictionaries, setLanguage } from "../../src/i18n";
import "../../src/editor/strings";
import { hasIcon } from "../../src/components/af-icon";
import { KEY_GROUPS, slotView, studioMarkup } from "../../src/editor/engine";

const read = (f: string): string => readFileSync(join(__dirname, "../../src/editor", f), "utf8");
const engine = read("engine.ts");
const css = read("studio.css");

afterEach(() => setLanguage("de"));

describe("the editor header", () => {
  it("has the x at the left, title with the format, then the undo group, the divider and the action group", () => {
    setLanguage("de");
    document.body.innerHTML = studioMarkup();
    const bar = document.querySelector(".topbar")!;
    const close = bar.querySelector(".tb-l #btnCancel")!;
    expect(close.localName).toBe("af-icon-button");
    expect(close.getAttribute("icon")).toBe("close");
    expect(close.getAttribute("label")).toBe("Schließen");
    for (const name of [close.getAttribute("icon")!, "save", "chevron-down"]) expect(hasIcon(name), name).toBe(true);
    expect([...bar.querySelectorAll(".tb-m .c-title > *")].map((e) => e.id || e.localName)).toEqual(["title", "fmt", "srcSize", "af-help"]);
    expect([...bar.querySelectorAll(".tb-r > *")].map((e) => e.className || e.id)).toEqual(["undo-group", "c-more", "tb-sep", "c-actions"]);
    expect([...bar.querySelectorAll("#actions > *")].map((e) => e.className.split(" ")[0] || e.id)).toEqual(["save-slot", "c-send", "c-send"]);
    expect(bar.querySelector("#btnSave")!.textContent).toBe("Speichern");
    expect(bar.querySelector("#btnPick")!.textContent).toBe("Rahmen wählen");
    expect(bar.querySelector("#btnSaveMain")!.getAttribute("variant")).toBe("primary");
  });

  it("lost the Fertig button, its sub line and the separate target menu", () => {
    document.body.innerHTML = studioMarkup();
    expect(document.querySelector("#btnDone, #btnTarget, .c-target, .c-done")).toBeNull();
    for (const lang of ["de", "en"] as const) {
      const d = dictionaries[lang];
      for (const k of ["studio.done", "studio.doneTip", "studio.withoutSend", "studio.for", "studio.targetLabel", "studio.sendTo2", "studio.unsaved", "k.done"])
        expect(d[k], `${lang} ${k}`).toBeUndefined();
    }
    expect(css).not.toMatch(/tbtn|c-target|c-done|has-sub/);
  });

  it("names Speichern and the status in German and English", () => {
    expect(dictionaries.de["studio.save"]).toBe("Speichern");
    expect(dictionaries.de["studio.saved"]).toBe("Gespeichert");
    expect(dictionaries.de["studio.saving"]).toBe("Speichert …");
    expect(dictionaries.en["studio.save"]).toBe("Save");
    expect(dictionaries.en["studio.saved"]).toBe("Saved");
  });

  it("sends with the shortcut table: Cmd Enter sends, Cmd S saves, there is no Fertig row", () => {
    const rows = KEY_GROUPS.flatMap((g) => g.rows);
    expect(rows.find((r) => r.l === "k.done")).toBeUndefined();
    expect(rows.find((r) => r.l === "k.send")!.keys).toEqual([["mod", "enter"]]);
    expect(rows.find((r) => r.l === "k.save")!.keys).toEqual([["mod", "S"]]);
  });
});

describe("the save slot", () => {
  it("shows Speichern while there is something to save and the status once there is not, with frames ticked", () => {
    expect(slotView("dirty", 2)).toEqual({ save: true, pick: false, status: false, main: "send", busy: false });
    expect(slotView("clean", 1)).toMatchObject({ save: false, status: true, main: "send" });
    expect(slotView("saved", 1)).toMatchObject({ save: false, status: true });
    expect(slotView("saving", 1)).toMatchObject({ save: true, status: false, busy: true });
    expect(slotView("error", 1)).toMatchObject({ save: true, status: false });
  });

  it("offers Rahmen wählen beside a primary Speichern when no frame is ticked, and keeps both slots", () => {
    for (const st of ["clean", "dirty", "saving", "saved", "error"] as const) {
      expect(slotView(st, 0)).toMatchObject({ save: false, pick: true, status: false, main: "save" });
    }
    expect(slotView("saving", 0).busy).toBe(true);
  });
});

describe("the leave dialog ranks", () => {
  it("keeps editing quiet and focused, discard destructive-quiet, save the primary", () => {
    const at = engine.indexOf("function askLeave");
    const body = engine.slice(at, engine.indexOf("function cancel", at));
    const order = [...body.matchAll(/kind: "([a-z-]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["quiet", "destructive-quiet", "primary"]);
    expect(body).toMatch(/label: L\("keepEditing"\), kind: "quiet", focus: true/);
    expect(dictionaries.de["studio.saveAndClose"]).toBe("Speichern");
    expect(dictionaries.de["studio.discardTitle"]).toBe("Änderungen speichern?");
    expect(dictionaries.de["studio.discardText"]).toBe("Du hast {title} geändert. Wenn du verwirfst, bleibt nur das Original in der Bibliothek.");
  });
});

describe("the tool strip", () => {
  it("draws the open tool filled where af-icon has a chosen form, with the ink mark and no wash", () => {
    expect(engine).toMatch(/FILLED_TOOL[^;]*exposure: "exposure"/);
    expect(engine).toMatch(/b\.querySelector\("af-icon"\)\?\.toggleAttribute\("filled", on\)/);
    expect(css).not.toMatch(/@keyframes tab-rule/);
    expect(css).not.toMatch(/\.citem|af-tool-item[^{]*\{[^}]*background/);
  });

  it("puts the three areas on the shared tabs, so the ink rule follows the measured label", () => {
    expect(engine).toMatch(/document\.createElement\("af-segmented-nav"\)/);
    expect(css).not.toMatch(/\.ctool|\.c-modes \.ink/);
  });
});

describe("the Rahmen wählen tip keeps its Alt+Down promise", () => {
  it("opens the same chooser from the keyboard on #btnPick", () => {
    expect(dictionaries.de["studio.pickTip"]).toMatch(/Alt/);
    expect(engine).toMatch(/\$\("#btnPick"\)\.addEventListener\("keydown", \(e\) => \{\s*if \(e\.altKey && e\.key === "ArrowDown"\) \{\s*e\.preventDefault\(\);\s*targetPicker\(\$\("#btnPick"\)\);/);
  });
});
