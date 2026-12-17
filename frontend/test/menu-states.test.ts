// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfMenu, type MenuItem } from "../src/components/af-menu";
import { setLanguage } from "../src/i18n";

const rules = (styles: unknown) => {
  const css = ([styles].flat(Infinity) as { cssText: string }[])
    .map((s) => s.cssText)
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel = "", body = ""]) => ({ sel: sel.trim().replace(/\s+/g, " "), body: body.replace(/\s+/g, " ").trim() }));
};

const ITEMS: MenuItem[] = [
  { id: "h1", label: "Format", heading: true },
  { id: "all", label: "Alle", checked: true },
  { id: "portrait", label: "Hochformat", checked: false },
  { id: "h2", label: "Aktionen", heading: true },
  { id: "select", label: "Auswählen", icon: "select" },
  { id: "trash", label: "Löschen", icon: "trash", destructive: true },
];

afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

async function open(items: MenuItem[] = ITEMS): Promise<AfMenu> {
  setLanguage("de");
  const menu = document.createElement("af-menu") as AfMenu;
  menu.items = items;
  menu.label = "Filter";
  const trigger = document.createElement("button");
  trigger.slot = "trigger";
  menu.append(trigger);
  document.body.append(menu);
  await menu.updateComplete;
  trigger.click();
  await menu.updateComplete;
  await menu.updateComplete;
  return menu;
}

describe("af-menu states", () => {
  it("sets the chosen choice at 600 in ink with a trailing check, and the action at rest weight", async () => {
    const menu = await open();
    const radios = [...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false"]);
    expect(radios[0]!.querySelector('af-icon[name="check"]')).not.toBeNull();
    expect(radios[1]!.querySelector('af-icon[name="check"]')).toBeNull();
    const r = rules(AfMenu.styles);
    expect(r.find((x) => x.sel === '.item[aria-checked="true"]')!.body).toMatch(/color: var\(--af-text\);.*font: var\(--af-type-ui-strong\)/);
    const base = r.find((x) => x.sel === ".item")!.body;
    expect(base).toContain("color: var(--af-text-2)");
    expect(base).toContain("font: var(--af-type-ui)");
    // a plain action keeps the rest weight and has its leading icon
    const action = menu.shadowRoot!.querySelector<HTMLElement>('[role="menuitem"] af-icon[name="select"]')!.parentElement!;
    expect(action.getAttribute("aria-checked")).toBeNull();
  });

  it("gives an item the row layer on hover and press as its one cue, and paints nothing behind a chosen item", () => {
    const all = rules(AfMenu.styles);
    expect(all.find((x) => x.sel === ".item:hover:not([disabled])")!.body).toBe("background-color: var(--af-layer-hover);");
    expect(all.find((x) => x.sel === ".item:active:not([disabled])")!.body).toBe("background-color: var(--af-layer-pressed);");
    for (const x of all.filter((y) => /\.item/.test(y.sel) && !/\.sheet-list|:host/.test(y.sel))) {
      if (!/:focus-visible|\.active|aria-checked|destructive/.test(x.sel)) continue;
      expect(x.body, x.sel).not.toMatch(/background/);
    }
  });

  it("draws the keyboard ring inside the menu's padding, the ring alone", () => {
    const focus = rules(AfMenu.styles).find((x) => x.sel === ".item:focus-visible")!;
    expect(focus.body).toContain("outline-offset: calc(-1 * var(--af-rule-w))");
    expect(focus.body).not.toMatch(/(^|; )color:|background/);
  });

  it("renders a group heading that is not an item: no button, skipped by the keyboard", async () => {
    const menu = await open();
    const headings = [...menu.shadowRoot!.querySelectorAll<HTMLElement>(".heading")];
    expect(headings.map((h) => h.textContent)).toEqual(["Format", "Aktionen"]);
    for (const h of headings) {
      expect(h.tagName).toBe("DIV");
      expect(h.getAttribute("role")).toBe("presentation");
    }
    expect(menu.shadowRoot!.querySelectorAll("button.item")).toHaveLength(4);
  });

  it("keeps the destructive entry in its own colour in every state", () => {
    const sel = rules(AfMenu.styles).find((x) => x.sel.includes(".item.destructive:hover"))!;
    expect(sel.body).toBe("color: var(--af-destructive-text);");
  });

  it("starts every label at one x: an item without an icon keeps the icon column empty when another item has one", async () => {
    const menu = await open();
    const items = [...menu.shadowRoot!.querySelectorAll<HTMLElement>(".item")];
    // every item leads with one icon box before its label, empty where the item has no icon
    expect(items.map((i) => i.firstElementChild?.localName)).toEqual(["af-icon", "af-icon", "af-icon", "af-icon"]);
    expect(items.map((i) => i.firstElementChild?.getAttribute("name"))).toEqual(["", "", "select", "trash"]);
    // a menu without any icon renders no empty column
    const plain = await open([
      { id: "a", label: "A", checked: true },
      { id: "b", label: "B", checked: false },
    ]);
    expect([...plain.shadowRoot!.querySelectorAll(".item")].map((i) => i.firstElementChild?.localName)).toEqual(["span", "span"]);
  });

  it("keeps the reason of a disabled item readable: only its icon and label dim, the hint keeps the second grey", async () => {
    const menu = await open([
      { id: "go", label: "Löschen", icon: "trash", disabled: true, hint: "Wird gerade angezeigt." },
      { id: "plain", label: "Öffnen", icon: "library" },
    ]);
    const [hinted, plain] = [...menu.shadowRoot!.querySelectorAll<HTMLElement>("button.item")];
    expect(hinted!.querySelector(".name")?.textContent).toBe("Löschen");
    expect(hinted!.querySelector(".hint")?.textContent).toBe("Wird gerade angezeigt.");
    expect(hinted!.classList.contains("hinted")).toBe(true);
    expect(hinted!.hasAttribute("disabled")).toBe(true);
    expect(plain!.querySelector(".hint")).toBeNull();
    const r = rules(AfMenu.styles);
    expect(r.find((x) => x.sel === ".item.hinted[disabled]")!.body).toBe("opacity: 1;");
    expect(r.find((x) => x.sel === ".item.hinted[disabled] af-icon, .item.hinted[disabled] .name")!.body).toBe("opacity: var(--af-disabled-opacity);");
    expect(r.find((x) => x.sel === ".hint")!.body).toContain("color: var(--af-text-2)");
  });

  it("says it is open on its host, so a trigger that hides at rest stays visible while the menu is up", async () => {
    const menu = await open();
    expect(menu.hasAttribute("open")).toBe(true);
  });
});
