// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { AfSheet } from "../src/components/af-sheet";
import "../src/components/af-sheet";

// no animation engine: sheets open and close at once, as under the motion helpers' fallback
(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

function sheet(heading: string): AfSheet {
  const s = document.createElement("af-sheet") as AfSheet;
  s.heading = heading;
  s.variant = "dialog";
  s.addEventListener("af-close", () => (s.open = false));
  document.body.append(s);
  made.push(s);
  return s;
}

async function settle(...sheets: AfSheet[]): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await Promise.all(sheets.map((s) => s.updateComplete));
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

describe("sheet stack", () => {
  it("does not pull focus back behind a sheet that was opened from the closing one", async () => {
    const opener = document.createElement("button");
    document.body.append(opener);
    made.push(opener);
    opener.focus();
    const a = sheet("A");
    const inA = document.createElement("button");
    a.append(inA);
    a.open = true;
    await settle(a);
    inA.focus();
    const b = sheet("B");
    const inB = document.createElement("button");
    b.append(inB);
    b.open = true;
    await settle(a, b);
    inB.focus();
    a.open = false; // A hands over to B, as a "replace this sheet" flow does
    await settle(a, b);
    expect(document.activeElement).toBe(inB);
    b.open = false;
    await settle(a, b);
    // B inherits where focus goes back to: A's opener, not A's vanished button
    expect(document.activeElement).toBe(opener);
  });

  it("restores focus into the sheet below when the top one closes", async () => {
    const a = sheet("A");
    const inA = document.createElement("button");
    a.append(inA);
    a.open = true;
    await settle(a);
    inA.focus();
    const b = sheet("B");
    b.open = true;
    await settle(a, b);
    b.open = false;
    await settle(a, b);
    expect(document.activeElement).toBe(inA);
    expect(a.open).toBe(true);
  });

  it("closes only the topmost sheet on Escape", async () => {
    const a = sheet("A");
    const b = sheet("B");
    a.open = true;
    await settle(a);
    b.open = true;
    await settle(a, b);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(a, b);
    expect(b.open).toBe(false);
    expect(a.open).toBe(true);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(a, b);
    expect(a.open).toBe(false);
  });

  it("closes only the inner sheet when a sheet inside another sheet's content closes", async () => {
    // the import's album menu on a phone: a sheet slotted into the import sheet, each with its own owner
    const outer = sheet("Importieren");
    const menu = document.createElement("div");
    const root = menu.attachShadow({ mode: "open" });
    const inner = document.createElement("af-sheet") as AfSheet;
    inner.heading = "Album";
    inner.variant = "dialog";
    inner.addEventListener("af-close", () => (inner.open = false));
    root.append(inner);
    outer.append(menu);
    outer.open = true;
    await settle(outer);
    inner.open = true;
    await settle(outer, inner);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(outer, inner);
    expect(inner.open).toBe(false);
    expect(outer.open).toBe(true);
    // the outer sheet's own close still reaches its owner
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(outer, inner);
    expect(outer.open).toBe(false);
  });

  it("keeps the focus in a sheet that opened while the one it was opened from slid out", async () => {
    // a menu item on a phone: the menu's sheet slides out for a while, the settings sheet is already up and has the focus
    const opener = document.createElement("button");
    document.body.append(opener);
    made.push(opener);
    opener.focus();
    const menu = sheet("Mehr");
    const item = document.createElement("button");
    menu.append(item);
    menu.open = true;
    await settle(menu);
    item.focus();
    const settings = sheet("Rahmeneinstellungen");
    const proto = HTMLElement.prototype as { animate?: unknown };
    proto.animate = () => ({ finished: new Promise((ok) => setTimeout(ok, 30)), ready: Promise.resolve(), cancel() {} });
    try {
      menu.open = false;
      await menu.updateComplete;
      settings.open = true;
      await settle(menu, settings);
      expect(settings.shadowRoot!.activeElement?.localName).toBe("h2");
      await new Promise((ok) => setTimeout(ok, 120));
      await settle(menu, settings);
    } finally {
      proto.animate = undefined;
    }
    expect(settings.open).toBe(true);
    expect(settings.shadowRoot!.activeElement?.localName).toBe("h2");
    expect(document.activeElement).not.toBe(opener);
  });

  it("returns focus to the first opener when a sheet replaces the one it was opened from", async () => {
    // "Aus Medien" in the add sheet: the add sheet closes and the import opens in the same moment
    const opener = document.createElement("button");
    document.body.append(opener);
    made.push(opener);
    opener.focus();
    const add = sheet("Hinzufügen");
    const row = document.createElement("button");
    add.append(row);
    add.open = true;
    await settle(add);
    row.focus();
    const imp = sheet("Aus Medien importieren");
    // the add sheet slides out for a while (its row keeps the focus meanwhile), and the import is
    // nested deeper: the add sheet leaves the stack before the import joins it
    const proto = HTMLElement.prototype as { animate?: unknown };
    proto.animate = () => ({ finished: new Promise((ok) => setTimeout(ok, 30)) });
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    try {
      add.open = false;
      await add.updateComplete;
      imp.open = true;
      await settle(add, imp);
      await wait(80);
      imp.open = false;
      await settle(add, imp);
      await wait(80);
    } finally {
      proto.animate = undefined;
    }
    expect(document.activeElement).toBe(opener);
  });
});

describe("sheet aside", () => {
  it("a sheet closed while aside (its panel already out of sight) plays no exit, one closed in place does", async () => {
    const calls: string[] = [];
    const proto = HTMLElement.prototype as { animate?: unknown };
    proto.animate = function (this: HTMLElement) {
      calls.push(this.className);
      return { finished: Promise.resolve(), ready: Promise.resolve(), cancel() {} };
    };
    try {
      for (const aside of [true, false]) {
        const s = sheet(aside ? "aside" : "in place");
        s.variant = "sheet";
        s.open = true;
        await settle(s);
        calls.length = 0;
        s.aside = aside;
        await settle(s);
        expect(s.hasAttribute("aside")).toBe(aside);
        s.open = false;
        await settle(s);
        const exits = calls.filter((c) => /panel|scrim/.test(c));
        if (aside) expect(exits, "no exit animation for a sheet already aside").toEqual([]);
        else expect(exits.length).toBeGreaterThan(0);
      }
    } finally {
      proto.animate = undefined;
    }
  });
});
