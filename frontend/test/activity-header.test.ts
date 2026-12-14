import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain lab module
import { judge, judgePanel, sourceFails } from "../lab/activity-header.mjs";

const box = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom, width: right - left, height: bottom - top });
const select = (label: string, left: number, right: number) => ({ ...box(left, right, 180, 220), label, title: "Alle", aria: `${label}: Alle`, cut: false });
const wide = {
  overflow: 0,
  selects: [select("Ergebnis", 408, 540), select("Rahmen", 556, 686)],
  search: box(32, 392, 180, 220),
  minSearch: 180,
  maxSearch: 360,
  fieldH: 40,
  toolbar: box(32, 1408, 180, 220),
  headerText: box(32, 200, 100, 140),
  row: box(32, 1408, 280, 380),
  reset: false,
  resetBox: null,
  active: false,
  gapAbove: 32,
  gapBelow: 24,
  space: { above: 32, below: 24 },
};

describe("activity toolbar judge", () => {
  it("the source is the new toolbar", () => {
    const src = readFileSync(new URL("../src/views/frames/activity-view.ts", import.meta.url), "utf8");
    expect(sourceFails(src)).toEqual([]);
  });

  it("the source check catches the old registers, a pill and a stranded search", () => {
    expect(sourceFails('<af-filter-register variant="inline"')).not.toEqual([]);
    expect(
      sourceFails(
        "\n      .toolbar {\n        flex-wrap: wrap;\n      }\n      .toolbar af-field.search {\n        flex: 1 1 10px;\n        max-width: 9px;\n        margin-left: auto;\n      }",
      ).some((f: string) => f.includes("pushed right")),
    ).toBe(true);
  });

  it("accepts the one-row toolbar", () => {
    expect(judge(wide, 1440)).toEqual([]);
  });

  it("rejects a toolbar that wraps at 1024 px and above, accepts it below", () => {
    const wrapped = { ...wide, selects: [select("Ergebnis", 408, 540), { ...select("Rahmen", 32, 162), top: 240, bottom: 280 }] };
    expect(judge(wrapped, 1024).some((f: string) => f.includes("toolbar wraps"))).toBe(true);
    expect(judge(wrapped, 900).some((f: string) => f.includes("toolbar wraps"))).toBe(false);
  });

  it("rejects a toolbar off the header edge, an uncapped search and a cut demo value", () => {
    expect(judge({ ...wide, toolbar: box(48, 1408, 180, 220) }, 1440).length).toBeGreaterThan(0);
    expect(judge({ ...wide, search: box(32, 600, 180, 220) }, 1440).some((f: string) => f.includes("capped"))).toBe(true);
    expect(judge({ ...wide, selects: [{ ...select("Ergebnis", 408, 540), cut: true }, wide.selects[1]] }, 1440).some((f: string) => f.includes("cuts"))).toBe(true);
  });

  it("the reset link shows exactly while a filter is active", () => {
    expect(judge({ ...wide, active: true }, 1440).some((f: string) => f.includes("reset link is missing"))).toBe(true);
    expect(judge({ ...wide, reset: true }, 1440).some((f: string) => f.includes("without an active filter"))).toBe(true);
    expect(judge({ ...wide, active: true, reset: true, resetBox: box(702, 840, 182, 218) }, 1440)).toEqual([]);
  });

  it("the gaps come from the spacing scale", () => {
    expect(judge({ ...wide, gapAbove: 20 }, 1440).some((f: string) => f.includes("header to toolbar"))).toBe(true);
    expect(judge({ ...wide, gapBelow: 40 }, 1440).some((f: string) => f.includes("first day heading"))).toBe(true);
  });

  it("narrow keeps search and filter button and no selects", () => {
    const narrow = { ...wide, selects: [], search: box(16, 333, 130, 166), buttonBox: box(341, 385, 126, 170), row: box(16, 374, 280, 380) };
    expect(judge(narrow, 390)).toEqual([]);
    expect(judge({ ...narrow, selects: wide.selects }, 390)).not.toEqual([]);
  });

  it("the open panel: one checked, no count of 0, counts right, keyboard", () => {
    const items = [
      { label: "Alle", checked: true, count: "12", countRight: true },
      { label: "Ersetzt", checked: false, count: "2", countRight: true },
    ];
    const ok = { items, current: "Alle", arrowMoved: true, escapeClosed: true, focusBack: true };
    expect(judgePanel(ok)).toEqual([]);
    expect(judgePanel({ ...ok, items: [...items, { label: "Abgebrochen", checked: false, count: "0", countRight: true }] })).toHaveLength(1);
    expect(judgePanel({ ...ok, escapeClosed: false })).toHaveLength(1);
  });
});
