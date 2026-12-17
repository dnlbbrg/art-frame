// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfField } from "../src/components/af-fields";

async function field(set: Partial<AfField>): Promise<AfField> {
  const el = document.createElement("af-field") as AfField;
  Object.assign(el, set);
  document.body.append(el);
  await el.updateComplete;
  return el;
}
const css = AfField.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-field value (one numeric value field)", () => {
  it("shows the value through its format, a fixed width of chars figures and the unit beside it", async () => {
    const el = await field({ variant: "value", type: "decimal", value: "-1.5", unit: "°", chars: 5, format: (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n).toFixed(1).replace(".", ",")}` });
    const input = el.shadowRoot!.querySelector("input")!;
    expect(input.value).toBe("−1,5");
    expect(input.classList.contains("num")).toBe(true);
    expect(el.shadowRoot!.querySelector<HTMLElement>(".box")!.getAttribute("style")).toContain("--_chars:5");
    expect(el.shadowRoot!.querySelector(".unit.deg")?.textContent).toBe("°");
    expect(css).toMatch(/:host\(\[variant="value"\]\) input \{[^}]*width: calc\(var\(--_chars\) \* var\(--af-figure-w\)\);[^}]*font-variant-numeric: tabular-nums;/);
    el.remove();
  });

  it("reads a typed value with a typographic minus, a plus, a comma or the unit as a plain number", async () => {
    const el = await field({ variant: "value", type: "decimal", value: "0", unit: "%" });
    const got: string[] = [];
    el.addEventListener("af-input", (e) => got.push((e as CustomEvent<string>).detail));
    const input = el.shadowRoot!.querySelector("input")!;
    for (const typed of ["−2,5", "+3", "150 %"]) {
      input.value = typed;
      input.dispatchEvent(new Event("change"));
    }
    expect(got).toEqual(["-2.5", "3", "150"]);
    el.remove();
  });

  it("puts the old value back on Escape and commits nothing, also when the field then blurs", async () => {
    const el = await field({ variant: "value", type: "decimal", value: "100", unit: "%" });
    const commits: string[] = [];
    el.addEventListener("af-commit", (e) => commits.push((e as CustomEvent<string>).detail));
    const input = el.shadowRoot!.querySelector("input")!;
    input.dispatchEvent(new FocusEvent("focus"));
    input.value = "250";
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    input.dispatchEvent(new Event("change"));
    expect(input.value).toBe("100");
    expect(el.value).toBe("100");
    expect(commits).toEqual([]);
    el.remove();
  });

  it("keeps the levels chevron inside the same box and asks for the menu", async () => {
    const el = await field({ variant: "value", type: "decimal", value: "100", unit: "%", menu: true, menuLabel: "Zoomstufen" });
    const btn = el.shadowRoot!.querySelector<HTMLButtonElement>(".box button.menu")!;
    expect(btn.getAttribute("aria-label")).toBe("Zoomstufen");
    let asked = false;
    el.addEventListener("af-menu", () => (asked = true));
    btn.click();
    expect(asked).toBe(true);
    el.remove();
  });
});

describe("af-field inline (rename in place)", () => {
  it("hangs by its padding and border so the text stays on the column, and hover or focus change no geometry", () => {
    expect(css).toMatch(
      /:host\(\[variant="inline"\]\) \{[^}]*margin: calc\(-1 \* \(var\(--af-field-pad-block\) \+ var\(--af-line-w\)\)\) calc\(-1 \* \(var\(--af-field-pad-inline\) \+ var\(--af-line-w\)\)\);/,
    );
    expect(css).toMatch(/:host\(\[variant="inline"\]\) \.box \{[^}]*padding: var\(--af-field-pad-block\) var\(--af-field-pad-inline\);[^}]*border-color: transparent;/);
    for (const m of css.matchAll(/([^{}]*\.box:(?:hover|focus-within)[^{}]*)\{([^{}]*)\}/g)) expect(m[2], m[1]).not.toMatch(/padding|height|margin|font|border-width/);
  });
});
