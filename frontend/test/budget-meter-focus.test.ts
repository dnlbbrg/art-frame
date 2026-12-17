// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { budgetMeterStyles } from "../src/views/schedules/budget-meter-styles";

const css = (budgetMeterStyles as unknown as { cssText?: string }[])
  .map((s) => s.cssText ?? "")
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (selector: string): string => {
  for (const [, sel = "", body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (sel.replace(/\s+/g, " ").trim() === selector) return body.replace(/\s+/g, " ").trim();
  return "";
};

describe("keyboard focus on a part of the request meter", () => {
  it("draws its ring inside the bar with a gap in the card colour, so it shows on the white confirmations part in dark and is not clipped", () => {
    const body = rule(".seg > span:focus-visible, .reserve span:focus-visible");
    expect(body).toContain("outline-offset: calc(-1 * var(--af-rule-w))");
    expect(body).toMatch(/box-shadow: inset 0 0 0 calc\(2 \* var\(--af-rule-w\)\) var\(--af-surface-raised\)/);
  });
});
