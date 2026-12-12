// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AfButton, type ButtonVariant } from "../src/components/af-button";
import "../src/components/af-button";

const made: AfButton[] = [];
beforeEach(() => {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);
});
afterEach(() => {
  made.splice(0).forEach((e) => e.remove());
  document.head.querySelectorAll("style").forEach((s) => s.remove());
});

/**
 * happy-dom has no `:host` and no pointer states, so the component's own stylesheet is mapped onto a light DOM copy:
 * `:host(x)` becomes `.h` plus x, `:hover` and `:active` become the classes `is-hover` and `is-active`. The cascade
 * (specificity and order) that decides the result is the component's own.
 */
const source = AfButton.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/@media \(hover: hover\)/g, "@media all")
  .replace(/:host\(/g, ".h:is(")
  .replace(/:host\b/g, ".h")
  .replace(/:hover/g, ".is-hover")
  .replace(/:active/g, ".is-active");

/** Every colour token the stylesheet reads gets its own rgb value, so a computed colour names the token that won. */
const tokens = [...new Set(source.match(/--af-[\w-]+(?=\))/g) ?? [])].sort();
const ink = (token: string): string => `rgb(${tokens.indexOf(token) + 1}, 0, 0)`;
const css = `.h { ${tokens.map((t) => `${t}: ${ink(t)};`).join(" ")} }\n${source}`;

interface Probe {
  variant: ButtonVariant | "";
  pressed: boolean;
  hover?: boolean;
  active?: boolean;
  inverse?: boolean;
}

/** The fill, the border and the ink the real button gets in one state. */
function look(p: Probe): { bg: string; border: string; color: string; aria: string | null } {
  const host = document.createElement("div");
  host.className = "h";
  if (p.variant) host.setAttribute("variant", p.variant);
  if (p.pressed) host.setAttribute("pressed", "");
  if (p.inverse) host.setAttribute("inverse", "");
  const b = document.createElement("button");
  b.className = ["btn", p.hover ? "is-hover" : "", p.active ? "is-active" : ""].join(" ").trim();
  b.setAttribute("aria-disabled", "false");
  if (p.pressed) b.setAttribute("aria-pressed", "true");
  host.append(b);
  document.body.append(host);
  const cs = getComputedStyle(b);
  const out = { bg: cs.backgroundColor, border: cs.borderColor, color: cs.color, aria: b.getAttribute("aria-pressed") };
  host.remove();
  return out;
}

async function button(set: Partial<AfButton>): Promise<AfButton> {
  const el = document.createElement("af-button") as AfButton;
  Object.assign(el, set);
  el.textContent = "Auto";
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

describe("af-button pressed", () => {
  it("puts aria-pressed on the real button: false for a toggle that is off, absent for a plain button", async () => {
    const inner = (el: AfButton): HTMLButtonElement => el.shadowRoot!.querySelector("button")!;
    expect(inner(await button({})).hasAttribute("aria-pressed")).toBe(false);
    const off = await button({ toggle: true });
    expect(inner(off).getAttribute("aria-pressed")).toBe("false");
    off.pressed = true;
    await off.updateComplete;
    expect(inner(off).getAttribute("aria-pressed")).toBe("true");
    expect(off.hasAttribute("pressed")).toBe(true);
  });

  const variants: ButtonVariant[] = ["secondary", "primary", "quiet", "destructive", "destructive-quiet"];
  for (const variant of variants) {
    it(`${variant}: the selected fill wins at rest, on hover, on press and on both`, () => {
      const states: Probe[] = [{}, { hover: true }, { active: true }, { hover: true, active: true }].map((s) => ({ variant, pressed: true, ...s }));
      const [rest, hover, active, both] = states.map(look);
      expect(rest!.bg).toBe(ink("--af-selected"));
      expect(rest!.color).toBe(ink("--af-text-on-selected"));
      expect(hover!.bg).toBe(ink("--af-selected-hover"));
      expect(active!.bg).toBe(ink("--af-strong-pressed"));
      expect(both!.bg).toBe(ink("--af-strong-pressed"));
      for (const s of [rest!, hover!, active!, both!]) expect(s.color).toBe(ink("--af-text-on-selected"));
    });
  }

  it("inverse primary keeps the selected fill while pressed, hover included", () => {
    const fills = [{}, { hover: true }, { active: true }].map((s) => look({ variant: "primary", pressed: true, inverse: true, ...s }).bg);
    expect(fills).toEqual([ink("--af-selected"), ink("--af-selected-hover"), ink("--af-strong-pressed")]);
  });

  it("an unpressed button keeps its own look, so the pressed rules are what changes it", () => {
    expect(look({ variant: "primary", pressed: false, hover: true }).bg).toBe(ink("--af-primary-hover"));
    expect(look({ variant: "destructive", pressed: false, hover: true }).bg).toBe(ink("--af-destructive-hover"));
    expect(look({ variant: "secondary", pressed: false }).bg).toBe(ink("--af-surface-raised"));
  });
});
