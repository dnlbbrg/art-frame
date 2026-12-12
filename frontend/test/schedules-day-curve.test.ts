// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { beforeAll, describe, expect, it } from "vitest";
import { formatNumber, setLanguage } from "../src/i18n";
import "../src/views/schedules/usage-charts";
import { columnsUnder, hourlyScale, midLabelFree } from "../src/views/schedules/usage-charts";
import { lineOf, q, qa, settle, text } from "./support/schedules-components";

beforeAll(() => {
  setLanguage("de", "24");
});

describe("day curve: bars on an hourly axis, never against the day's share", () => {
  const curve = async (hourly: number[], hour: number, share = 5000) => {
    const el = document.createElement("af-day-curve") as LitElement & { hourly: number[]; hour: number; share: number };
    el.hourly = hourly;
    el.hour = hour;
    el.share = share;
    document.body.append(el);
    await settle(el);
    const heights = qa<HTMLElement>(el, ".col i").map((i) => i.style.height);
    return { el, heights, scale: lineOf(el, ".scale:not(.mid) span"), mid: lineOf(el, ".scale.mid span:not(.off)") };
  };
  const day = (fill: Record<number, number>): number[] => Array.from({ length: 24 }, (_, i) => fill[i] ?? 0);

  it("rounds the axis top to a readable figure", () => {
    expect(hourlyScale([])).toBe(0);
    expect(hourlyScale([0, 0])).toBe(0);
    expect(hourlyScale([1])).toBe(1);
    expect(hourlyScale([7])).toBe(10);
    expect(hourlyScale([118])).toBe(200);
    expect(hourlyScale([230])).toBe(250);
    expect(hourlyScale([260])).toBe(500);
    expect(hourlyScale([1000])).toBe(1000);
  });

  it("empty day: no axis, the sentence alone", async () => {
    const { el, scale } = await curve(day({}), 14);
    expect(scale).toBe("");
    expect(q(el, ".scale")).toBeNull();
    expect(q(el, ".cols"), "the hourly grid is still drawn").not.toBeNull();
    expect(q(el, ".cols i"), "zero is a claim, no line is the truth").toBeNull();
    el.remove();
  });

  it("one hour: its bar reaches its share of the labelled axis top", async () => {
    const { el, heights, scale, mid } = await curve(day({ 9: 70 }), 9);
    expect(scale).toBe("100 pro Stunde");
    expect(mid).toBe("50");
    expect(heights[9]).toBe("70%");
    expect(q(el, ".none")).toBeNull();
    el.remove();
  });

  it("peak hour: the tallest bar stays under the axis top, the others in proportion", async () => {
    const { el, heights, scale } = await curve(day({ 2: 60, 4: 118, 10: 30 }), 12);
    expect(scale).toBe("200 pro Stunde");
    expect(heights[4]).toBe("59%");
    expect(heights[2]).toBe("30%");
    expect(heights[10]).toBe("15%");
    el.remove();
  });

  it("over the share: the plot still reads per hour and draws no share rule or day line", async () => {
    const { el, scale } = await curve(day({ 1: 900, 2: 2400, 3: 2000 }), 3, 5000);
    expect(scale).toBe(`${formatNumber(2500)} pro Stunde`);
    expect(text(el)).not.toContain("Anteil");
    expect(q(el, "polyline")).toBeNull();
    expect(q(el, ".plot")!.getAttribute("aria-label")).toBe(`Verlauf heute: ${formatNumber(5300)} von ${formatNumber(5000)} Abrufen`);
    el.remove();
  });

  it("drops the mid label when a bar in the last three hours reaches it, so no bar runs behind it", async () => {
    // peak in hour 23: the bar is the axis top, so it crosses the mid rule right under the label
    const late = await curve(day({ 3: 40, 23: 240 }), 23);
    expect(late.scale).toBe("250 pro Stunde");
    expect(q(late.el, ".scale.mid"), "the mid rule stays").not.toBeNull();
    expect(q(late.el, ".scale.mid span:not(.off)")).toBeNull();
    late.el.remove();
    for (const [hour, peak, shown] of [
      [21, 21, false],
      [23, 22, false],
      [23, 20, true],
      [12, 12, true],
    ] as const) {
      const { el, mid } = await curve(day({ 3: 40, [peak]: 240 }), hour);
      expect(mid, `peak at ${peak}, now ${hour}`).toBe(shown ? "125" : "");
      el.remove();
    }
    // A late bar below the mid rule leaves the label alone.
    const low = await curve(day({ 3: 240, 23: 110 }), 23);
    expect(low.mid).toBe("125");
    low.el.remove();
  });

  it("counts only hours that have passed against the mid label", () => {
    expect(midLabelFree(day({ 22: 240 }), 23, 250, 3)).toBe(false);
    expect(midLabelFree(day({ 22: 125 }), 23, 250, 3), "exactly at the rule").toBe(false);
    expect(midLabelFree(day({ 22: 124 }), 23, 250, 3)).toBe(true);
    expect(midLabelFree(day({ 23: 240 }), 22, 250, 3), "hour 23 is still to come").toBe(true);
    expect(midLabelFree(day({}), 23, 0, 3), "no axis, no label").toBe(false);
  });

  // plot widths of the curve at 320, 390 and 1440 px viewports; a long label ("125 000", about 44 px)
  // and the usual one ("2 500", about 28 px) in the 11 px meta figure
  it.each([
    [320, 256, 28, 3],
    [320, 256, 44, 5],
    [390, 326, 28, 3],
    [390, 326, 44, 4],
    [1440, 700, 28, 1],
    [1440, 700, 44, 2],
  ])("measures the mid label against the columns (viewport %i: plot %i px, label %i px covers %i)", (_vp, plot, label, cols) => {
    expect(columnsUnder(label, plot)).toBe(cols);
  });

  it("measures nothing for no label and everything for a plot without width", () => {
    expect(columnsUnder(0, 300)).toBe(0);
    expect(columnsUnder(40, -2)).toBe(24);
    expect(columnsUnder(4000, 300)).toBe(24);
  });

  it("lets a long label step aside for a bar further left than the last three hours", () => {
    // a bar in hour 19 under a label that covers five columns (19 to 23) hides it; under three it does not
    expect(midLabelFree(day({ 19: 240 }), 23, 250, 5)).toBe(false);
    expect(midLabelFree(day({ 19: 240 }), 23, 250, 3)).toBe(true);
  });

  it("measures the rendered label against the rendered plot, again after a resize", async () => {
    const widths = { plot: 256, label: 44 };
    const proto = HTMLElement.prototype as unknown as { getBoundingClientRect: () => DOMRect };
    const original = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function (this: HTMLElement) {
      const w = this.classList.contains("plot") ? widths.plot : this.parentElement?.classList.contains("mid") ? widths.label : 0;
      return { width: w, height: 0, top: 0, left: 0, right: w, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
    try {
      // a peak in hour 19: only a label wider than the last four columns runs into it
      const { el } = await curve(day({ 3: 40, 19: 240 }), 23);
      const measure = (): void => (el as unknown as { measureMid: () => void }).measureMid();
      // the resize observer's first callback (happy-dom does not lay out, so the test calls it)
      measure();
      await settle(el);
      expect(lineOf(el, ".scale.mid span:not(.off)"), "44 px over a 256 px plot covers hours 19 to 23").toBe("");
      expect(q(el, ".scale.mid span.off"), "the hidden label keeps its box for the next measurement").not.toBeNull();
      widths.plot = 700;
      measure();
      await settle(el);
      expect(lineOf(el, ".scale.mid span:not(.off)"), "a wide plot: the label covers two columns only").toBe("125");
      el.remove();
    } finally {
      proto.getBoundingClientRect = original;
    }
  });

  it("ignores hours still to come when it sizes the axis", async () => {
    const { el, scale } = await curve(day({ 3: 40, 20: 400 }), 10);
    expect(scale).toBe("50 pro Stunde");
    el.remove();
  });
});
