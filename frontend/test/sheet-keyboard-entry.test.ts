// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfMenu } from "../src/components/af-menu";
import { AfSheet } from "../src/components/af-sheet";
import "../src/components/af-menu";
import "../src/components/af-sheet";
import { made, panel } from "./sheet-rig";

// no animation engine: sheets open and close at once, as under the motion helpers' fallback
(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

async function settle(...els: { updateComplete: Promise<unknown> }[]): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await Promise.all(els.map((s) => s.updateComplete));
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

describe("a sheet that starts on its footer button", () => {
  it("shows the footer before the button takes the focus", async () => {
    // a hidden footer cannot take the focus: the confirmation's "Abbrechen" (autofocus, in the footer) stayed on the opener
    const { root } = panel("medium");
    const sheet = document.createElement("af-sheet") as AfSheet;
    sheet.heading = "Löschen?";
    const keep = document.createElement("button");
    keep.slot = "footer";
    keep.setAttribute("autofocus", "");
    sheet.append(keep);
    root.append(sheet);
    let footerHidden: boolean | null = null;
    keep.focus = () => {
      footerHidden = sheet.shadowRoot!.querySelector("footer")!.hidden;
    };
    sheet.open = true;
    await settle(sheet);
    expect(footerHidden).toBe(false);
  });
});

describe("the menu of a phone, a bottom sheet", () => {
  async function openMenu(size: "narrow" | "wide"): Promise<AfMenu> {
    const { root } = panel(size);
    const menu = document.createElement("af-menu") as AfMenu;
    menu.label = "Mehr";
    menu.items = [
      { id: "a", label: "Eins" },
      { id: "b", label: "Zwei" },
    ];
    const trigger = document.createElement("button");
    trigger.slot = "trigger";
    menu.append(trigger);
    root.append(menu);
    await settle(menu);
    trigger.click();
    await settle(menu);
    return menu;
  }
  const tabFromFirstItem = async (menu: AfMenu): Promise<void> => {
    const item = menu.shadowRoot!.querySelector<HTMLElement>(".item")!;
    item.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, composed: true }));
    await settle(menu);
  };

  it("keeps Tab inside the sheet instead of closing it", async () => {
    const menu = await openMenu("narrow");
    await tabFromFirstItem(menu);
    expect(menu.shadowRoot!.querySelector("af-sheet")!.hasAttribute("open")).toBe(true);
  });

  it("still closes the popover of a wide page on Tab", async () => {
    const menu = await openMenu("wide");
    expect(menu.shadowRoot!.querySelector(".pop")).not.toBeNull();
    await tabFromFirstItem(menu);
    expect(menu.shadowRoot!.querySelector(".pop")).toBeNull();
  });
});
