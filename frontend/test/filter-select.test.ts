// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfFilterSelect } from "../src/components/af-filter-select";
import "../src/components/af-filter-select";
import type { AfMenu } from "../src/components/af-menu";
import type { RegisterOption } from "../src/components/af-filter-register";

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

const OPTIONS: RegisterOption[] = [
  { id: "all", label: "Alle", count: 12 },
  { id: "shown", label: "Angezeigt", count: 2 },
  { id: "failed", label: "Fehlgeschlagen", count: 0 },
  { id: "cancelled", label: "Abgebrochen", count: 0 },
];

async function make(value: string, options = OPTIONS): Promise<AfFilterSelect> {
  const el = document.createElement("af-filter-select") as AfFilterSelect;
  el.label = "Ergebnis";
  el.options = options;
  el.value = value;
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}
const menu = (el: AfFilterSelect) => el.shadowRoot!.querySelector("af-menu") as AfMenu;

describe("filter select", () => {
  it("shows label and value on one button that names both and carries the full value as title", async () => {
    const el = await make("shown");
    const b = el.shadowRoot!.querySelector("button")!;
    expect(b.textContent).toContain("Ergebnis");
    expect(b.querySelector(".value")!.textContent).toBe("Angezeigt");
    expect(b.getAttribute("aria-label")).toBe("Ergebnis: Angezeigt");
    expect(b.title).toBe("Angezeigt");
  });

  it("lists the counts like a shortcut, checks the current one and leaves out options with a count of 0", async () => {
    const items = menu(await make("shown")).items;
    expect(items.map((i) => i.id)).toEqual(["all", "shown"]);
    expect(items.map((i) => i.shortcut)).toEqual(["12", "2"]);
    expect(items.map((i) => i.checked)).toEqual([false, true]);
  });

  it("keeps the current option even when its count is 0", async () => {
    const items = menu(await make("failed")).items;
    expect(items.map((i) => i.id)).toEqual(["all", "shown", "failed"]);
    expect(items.find((i) => i.id === "failed")!.checked).toBe(true);
  });

  it("an option without a count shows no shortcut and is always listed", async () => {
    const items = menu(
      await make("all", [
        { id: "all", label: "Alle" },
        { id: "a", label: "Bett" },
      ]),
    ).items;
    expect(items.map((i) => i.shortcut)).toEqual([undefined, undefined]);
    expect(items).toHaveLength(2);
  });

  it("emits af-change with the chosen id", async () => {
    const el = await make("all");
    let got = "";
    el.addEventListener("af-change", (e) => (got = (e as CustomEvent<string>).detail));
    menu(el).dispatchEvent(new CustomEvent("af-select", { detail: { id: "shown" } }));
    expect(got).toBe("shown");
  });

  it("wears the search field's underline, not a box", () => {
    const css = (AfFilterSelect.elementStyles as { cssText: string }[]).map((x) => x.cssText).join("\n");
    const box = /\.box\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(box).toMatch(/border:\s*0/);
    expect(box).toMatch(/border-bottom:\s*var\(--af-border-strong\)/);
    expect(box).toMatch(/background:\s*transparent/);
  });
});
