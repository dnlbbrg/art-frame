// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import "../src/components/af-weekdays";
import "../src/views/schedules/strings";
import { placeLine, summary } from "../src/views/schedules/describe";
import type { Rotation } from "../src/api/contract";
import { setLanguage } from "../src/i18n";

const cssOf = (c: { styles?: unknown }): string =>
  [c.styles]
    .flat(4)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n");

describe("af-weekdays, the one weekday register of both sheets", () => {
  it("is plain text with the red rule under the chosen days, never a chip", async () => {
    const css = cssOf(customElements.get("af-weekdays") as never);
    expect(css).toMatch(/aria-pressed="true"\] span \{[^}]*box-shadow: var\(--af-rule-under\)/);
    expect(css).not.toMatch(/background: var\(--af-(selected|surface-raised)/);
    expect(css).not.toMatch(/border: var\(--af-border-strong\)/);
  });

  it("toggles one day and fires the sorted array", async () => {
    setLanguage("de", "24");
    const el = document.createElement("af-weekdays") as HTMLElement & { days: number[]; updateComplete: Promise<unknown> };
    el.days = [0, 2];
    document.body.append(el);
    await el.updateComplete;
    const got: number[][] = [];
    el.addEventListener("af-change", (e) => got.push((e as CustomEvent<number[]>).detail));
    const buttons = el.shadowRoot!.querySelectorAll("button");
    expect(buttons[2]!.getAttribute("aria-pressed")).toBe("true");
    buttons[1]!.click();
    buttons[0]!.click();
    expect(got).toEqual([[0, 1, 2], [2]]);
    el.remove();
  });
});

describe("rotation row lines", () => {
  const r = { order: "shuffle", interval_minutes: 120, windows: [{}, {}], source: "albums", mode: "rotate" } as unknown as Rotation;
  it("line 1 is the rhythm alone, line 2 the place then the window count, joined by commas only", () => {
    setLanguage("de", "24");
    expect(summary(r, "Natur")).toBe("Alle 2 Std. zufällig aus Natur");
    expect(placeLine(r, ["Wohnzimmer"])).toBe("Wohnzimmer, 2 Zeitfenster");
    expect(placeLine({ ...r, windows: [] }, ["Büro links"])).toBe("Büro links");
  });
});
