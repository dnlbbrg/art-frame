// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfListItem } from "../src/components/af-list-item";
import "../src/components/af-list-item";

const made: AfListItem[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function row(attrs: Record<string, string> = {}, inner = "Titel"): Promise<AfListItem> {
  const el = document.createElement("af-list-item") as AfListItem;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.innerHTML = inner;
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = (): string =>
  AfListItem.styles
    .flat()
    .map((s) => ("cssText" in s ? s.cssText : ""))
    .join("\n")
    .replace(/\s+/g, " ");

describe("af-list-item", () => {
  it("renders a button by default, a link with href and nothing interactive when static", async () => {
    expect((await row()).shadowRoot!.querySelector("button.row")).not.toBeNull();
    expect((await row({ href: "#x" })).shadowRoot!.querySelector("a.row")).not.toBeNull();
    const info = await row({ static: "" });
    expect(info.shadowRoot!.querySelector("button, a")).toBeNull();
    expect(info.shadowRoot!.querySelector("div.row")).not.toBeNull();
  });

  it("gives the body the whole row when nothing trails: no gap before an empty tail", async () => {
    const tail = (el: AfListItem): HTMLElement => el.shadowRoot!.querySelector(".tail") as HTMLElement;
    expect(tail(await row()).hidden).toBe(true);
    expect(tail(await row({ expandable: "" })).hidden).toBe(false);
    const withValue = await row({}, 'Titel<span slot="trailing">52 %</span>');
    await new Promise((r) => setTimeout(r));
    await withValue.updateComplete;
    expect(tail(withValue).hidden).toBe(false);
    expect(css()).toMatch(/\.tail\[hidden\] \{ display: none; \}/);
  });

  it("draws selected as the red rule alone: a pseudo-element that only fades, no fill or wash", () => {
    expect(css()).toMatch(/\.row::before \{[^}]*width: var\(--af-rule-w\)[^}]*background: var\(--af-selected-rule\)[^}]*opacity: 0/);
    expect(css()).toMatch(/:host\(\[selected\]\) \.row::before, :host\(\[rule\]\[checked\]\) \.row::before \{ opacity: 1; \}/);
    expect(css()).not.toMatch(/selected-wash/);
    expect(css()).not.toMatch(/:host\(\[selected\]\) \.row \{[^}]*background/);
  });

  it("a checkable row with rule marks checked by the selection rule, not a check", async () => {
    const el = await row({ checkable: "", rule: "", checked: "" });
    expect(el.shadowRoot!.querySelector(".check")).toBeNull();
    expect(el.shadowRoot!.querySelector("button")!.getAttribute("aria-checked")).toBe("true");
    expect(css()).toMatch(/:host\(\[rule\]\[checked\]\) \.row::before/);
  });

  it("toggles a checkable row with role checkbox and fires af-toggle", async () => {
    const el = await row({ checkable: "" });
    const seen: boolean[] = [];
    el.addEventListener("af-toggle", (e) => seen.push((e as CustomEvent<{ checked: boolean }>).detail.checked));
    const b = el.shadowRoot!.querySelector("button")!;
    expect(b.getAttribute("role")).toBe("checkbox");
    expect(b.getAttribute("aria-checked")).toBe("false");
    b.click();
    await el.updateComplete;
    expect(seen).toEqual([true]);
    expect(el.shadowRoot!.querySelector("button")!.getAttribute("aria-checked")).toBe("true");
  });

  it("expands the detail slot and fires af-expand", async () => {
    const el = await row({ expandable: "" }, 'Titel<div slot="detail">Mehr</div>');
    const seen: boolean[] = [];
    el.addEventListener("af-expand", (e) => seen.push((e as CustomEvent<{ expanded: boolean }>).detail.expanded));
    const b = el.shadowRoot!.querySelector("button")!;
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(el.shadowRoot!.querySelector(".panel")!.hasAttribute("inert")).toBe(true);
    b.click();
    await el.updateComplete;
    expect(seen).toEqual([true]);
    expect(el.hasAttribute("expanded")).toBe(true);
    expect(el.shadowRoot!.querySelector(".panel")!.hasAttribute("inert")).toBe(false);
  });

  it("swallows a click while disabled", async () => {
    const el = await row({ disabled: "" });
    let fired = 0;
    el.addEventListener("af-activate", () => (fired += 1));
    el.shadowRoot!.querySelector("button")!.click();
    expect(fired).toBe(0);
  });

  it("takes its height from the row token, compact from the control token", () => {
    expect(css()).toMatch(/\.row \{[^}]*min-height: var\(--af-row-h\)/);
    expect(css()).toMatch(/:host\(\[density="compact"\]\) \.row \{[^}]*min-height: var\(--af-control-h\)/);
  });
});

describe("af-list-item radio", () => {
  it("exposes selected as role radio with aria-checked, not aria-current", async () => {
    const on = (await row({ radio: "", selected: "" })).shadowRoot!.querySelector("button")!;
    expect(on.getAttribute("role")).toBe("radio");
    expect(on.getAttribute("aria-checked")).toBe("true");
    expect(on.hasAttribute("aria-current")).toBe(false);
    expect((await row({ radio: "" })).shadowRoot!.querySelector("button")!.getAttribute("aria-checked")).toBe("false");
  });
});

describe("af-list-item radio group", () => {
  async function group(chosen: number): Promise<AfListItem[]> {
    const box = document.createElement("div");
    box.setAttribute("role", "radiogroup");
    const rows = Array.from({ length: 3 }, (_, i) => {
      const el = document.createElement("af-list-item") as AfListItem;
      el.radio = true;
      el.selected = i === chosen;
      box.append(el);
      return el;
    });
    document.body.append(box);
    made.push(...rows);
    await Promise.all(rows.map((r) => r.updateComplete));
    await Promise.all(rows.map((r) => r.updateComplete));
    return rows;
  }

  it("has one tab stop, the chosen row, and the others are taken out of the tab order", async () => {
    const rows = await group(1);
    expect(rows.map((r) => r.shadowRoot!.querySelector("button")!.getAttribute("tabindex"))).toEqual(["-1", null, "-1"]);
  });

  it("moves and chooses with the arrow keys, wrapping", async () => {
    const rows = await group(0);
    const clicked: number[] = [];
    rows.forEach((r, i) => r.shadowRoot!.querySelector("button")!.addEventListener("click", () => clicked.push(i)));
    rows[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    rows[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(clicked).toEqual([2, 0]);
  });
});
