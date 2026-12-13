// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfField, AfSwitch } from "../src/components/af-fields";

describe("af-field selection", () => {
  it("paints selected text in the panel's wash, never the browser's blue", () => {
    const css = AfField.styles.flat().map((s) => ("cssText" in s ? s.cssText : "")).join("\n").replace(/\s+/g, " ");
    expect(css).toMatch(/input::selection \{[^}]*background: var\(--af-selected-wash\);/);
  });
});

describe("af-field search", () => {
  it("hides the browser's own search cancel button, so only the field's clear button shows", () => {
    const css = AfField.styles.flat().map((s) => ("cssText" in s ? s.cssText : "")).join("\n").replace(/\s+/g, " ");
    expect(css).toMatch(/input\[type="search"\]::-webkit-search-cancel-button \{[^}]*display: none;/);
  });
});

async function field(set: Partial<AfField>): Promise<AfField> {
  const el = document.createElement("af-field") as AfField;
  Object.assign(el, set);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

describe("af-field inline", () => {
  it("commits on Enter and reverts on Escape", async () => {
    const el = await field({ variant: "inline", value: "Alt" });
    const commits: string[] = [];
    el.addEventListener("af-commit", (e) => commits.push((e as CustomEvent<string>).detail));
    const input = el.shadowRoot!.querySelector("input")!;
    input.dispatchEvent(new FocusEvent("focus"));
    input.value = "Neu";
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(commits).toEqual(["Neu"]);
    input.dispatchEvent(new FocusEvent("focus"));
    input.value = "Zwischen";
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(el.value).toBe("Neu");
    expect(commits).toEqual(["Neu"]);
    el.remove();
  });
});

describe("af-field number stepper", () => {
  it("steps by `step` inside min and max and shows the unit", async () => {
    const el = await field({ type: "number", stepper: true, min: 0, max: 20, step: 5, unit: "min", value: "15" });
    const [minus, plus] = [...el.shadowRoot!.querySelectorAll("af-icon-button")] as HTMLElement[];
    expect(el.shadowRoot!.querySelector(".unit")!.textContent).toBe("min");
    plus!.click();
    expect(el.value).toBe("20");
    plus!.click();
    expect(el.value).toBe("20");
    minus!.click();
    expect(el.value).toBe("15");
    el.remove();
  });
});

describe("af-switch description", () => {
  it("shows a second line under the label", async () => {
    const el = document.createElement("af-switch") as AfSwitch;
    el.label = "Aktiv";
    el.description = "Mehr dazu";
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".desc")!.textContent).toBe("Mehr dazu");
    // the description is its own grid row, so the track centres on the label's first line
    expect(el.shadowRoot!.querySelector(".text .desc")).toBeNull();
    el.remove();
  });
});

describe("af-switch look", () => {
  const css = AfSwitch.styles.flat().map((s) => ("cssText" in s ? s.cssText : "")).join("\n").replace(/\s+/g, " ");
  const rule = (sel: string): string => css.match(new RegExp(`(?:^|[};]) ?${sel.replace(/[[\]".*()]/g, "\\$&")} \\{([^}]*)\\}`))?.[1] ?? "";

  it("draws a square-cornered filled track from the switch tokens, never a pill, at the row's right edge", () => {
    const track = rule(".track");
    expect(track).toContain("width: var(--af-switch-w)");
    expect(track).toContain("height: var(--af-switch-h)");
    expect(track).toContain("border-radius: var(--af-radius-md)");
    expect(track).toContain("background-color: var(--af-switch-off)");
    expect(track).toContain("justify-self: end");
    expect(track).not.toContain("box-shadow");
    expect(rule('button[aria-checked="true"] .track')).toContain("background-color: var(--af-switch-on)");
  });

  it("uses one round white thumb in both states, moving by transform only", () => {
    const thumb = rule(".thumb");
    expect(thumb).toContain("border-radius: var(--af-radius-round)");
    expect(thumb).toContain("background-color: var(--af-switch-thumb)");
    expect(thumb).toContain("box-shadow: var(--af-shadow-switch-thumb)");
    expect(thumb).not.toContain("scale");
    expect(thumb).toContain("transform var(--af-dur-base) var(--af-ease-out)");
    expect(thumb).not.toMatch(/\b(left|width) var/);
    const on = rule('button[aria-checked="true"] .thumb');
    expect(on).toContain("transform: translateX(calc(var(--af-switch-w) - var(--af-switch-h)))");
    expect(on).not.toContain("background-color");
  });

  it("gives the row a 44 px target under a coarse pointer", () => {
    expect(css).toMatch(/@media \(pointer: coarse\) \{ button \{ min-height: var\(--af-target-min\); \}/);
  });
});

describe("af-field decimal stepper", () => {
  const typed = (el: AfField, text: string): HTMLInputElement => {
    const input = el.shadowRoot!.querySelector("input")!;
    input.value = text;
    input.dispatchEvent(new Event("input"));
    input.dispatchEvent(new Event("change"));
    return input;
  };

  it("is a text input with the decimal keypad and no native spinner", async () => {
    const el = await field({ type: "decimal", stepper: true, value: "1.5" });
    const input = el.shadowRoot!.querySelector("input")!;
    expect(input.getAttribute("type")).toBe("text");
    expect(input.getAttribute("inputmode")).toBe("decimal");
    expect(el.shadowRoot!.querySelectorAll("af-icon-button")).toHaveLength(2);
    el.remove();
  });

  it("takes a comma or a point, keeps the value a plain number and clamps to min and max", async () => {
    const el = await field({ type: "decimal", min: 0.5, max: 24, step: 0.5, value: "2" });
    const seen: string[] = [];
    el.addEventListener("af-input", (e) => seen.push((e as CustomEvent<string>).detail));
    typed(el, "1,5");
    typed(el, "2.25");
    typed(el, "99");
    typed(el, "abc");
    expect(seen).toEqual(["1.5", "2.25", "24", ""]);
    el.remove();
  });

  it("steps by the step from where the value is, in decimal and number mode alike", async () => {
    for (const type of ["decimal", "number"]) {
      const el = await field({ type, stepper: true, min: 0, max: 600, step: 5, value: "7" });
      const [minus, plus] = [...el.shadowRoot!.querySelectorAll("af-icon-button")] as HTMLElement[];
      plus!.click();
      expect(el.value).toBe("12");
      minus!.click();
      minus!.click();
      expect(el.value).toBe("2");
      el.remove();
    }
  });
});
