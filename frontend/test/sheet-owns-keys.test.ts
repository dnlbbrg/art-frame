// @vitest-environment happy-dom
// Which keys an open sheet owns: a modal one every key, a docked one only the keys that come from inside it.
import { afterEach, describe, expect, it } from "vitest";
import { sheetHoldsKey, type AfSheet } from "../src/components/af-sheet";
import "../src/components/af-sheet";
import { topLayers } from "../src/components/top-layer";
import type { PanelSize } from "../src/data/layout";
import { made, panel } from "./sheet-rig";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  topLayers.clear();
});

async function open(size: PanelSize, variant: "sheet" | "dialog"): Promise<{ sheet: AfSheet; inside: HTMLButtonElement }> {
  const { root } = panel(size);
  const sheet = document.createElement("af-sheet") as AfSheet;
  sheet.variant = variant;
  sheet.heading = "Bild wählen";
  const inside = document.createElement("button");
  sheet.append(inside);
  root.append(sheet);
  sheet.open = true;
  for (let i = 0; i < 4; i += 1) {
    await sheet.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return { sheet, inside };
}

/** What `sheetHoldsKey` answers to a key pressed on `target`, asked from a window listener like the page's own handlers. */
function holdsKeyFrom(target: EventTarget): boolean {
  let answer: boolean | null = null;
  const ask = (e: Event): void => {
    answer = sheetHoldsKey(e as KeyboardEvent);
  };
  window.addEventListener("keydown", ask);
  target.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
  window.removeEventListener("keydown", ask);
  return answer!;
}

describe("keys and an open sheet", () => {
  it("lets no page see a key while no sheet is open", () => {
    expect(holdsKeyFrom(document.body)).toBe(false);
  });

  it("holds every key while a dialog is open, wherever it comes from", async () => {
    const { sheet } = await open("wide", "dialog");
    expect(holdsKeyFrom(document.body)).toBe(true);
    sheet.open = false;
    await sheet.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
    expect(holdsKeyFrom(document.body)).toBe(false);
  });

  it("holds the keys of a docked sheet only when they come from inside it, the page beside it keeps its own", async () => {
    const { sheet, inside } = await open("wide", "sheet");
    expect(sheet.isDocked).toBe(true);
    expect(holdsKeyFrom(inside)).toBe(true);
    expect(holdsKeyFrom(document.body)).toBe(false);
  });
});
