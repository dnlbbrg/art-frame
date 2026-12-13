import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain lab module
import { judge, sourceFails } from "../lab/activity-header.mjs";

const box = (left: number, right: number, top: number, bottom: number) => ({ left, right, top, bottom });
const base = { fieldBorders: [0, 0], overflow: 0, button: 0, row: { ...box(32, 1408, 400, 500), width: 1376 }, header: box(32, 1408, 180, 236) };
const sb = (l: number, r: number, t: number, b: number) => ({ ...box(l, r, t, b), width: r - l });

describe("activity filter header", () => {
  it("the source has no rule between the filter groups and no stacked registers", () => {
    const src = readFileSync(new URL("../src/views/frames/activity-view.ts", import.meta.url), "utf8");
    expect(sourceFails(src)).toEqual([]);
  });

  it("the source check catches the old rule and the old column stack", () => {
    expect(sourceFails(".field + .field { border-left: var(--af-border); }\n      .search { flex: 1 1 10px; }")).toHaveLength(1);
    expect(sourceFails(".filters { display: flex; flex-direction: column; }\n      .search { flex: 1 1 10px; }")).toHaveLength(1);
    expect(sourceFails("\n      .search {\n        flex: 1 1 10px;\n        margin-left: auto;\n      }")).toHaveLength(1);
    expect(sourceFails("\n      .search {\n        width: 240px;\n      }")).toHaveLength(1);
  });

  it("accepts groups and search on one line at desktop width", () => {
    const m = { ...base, fields: [box(32, 669, 180, 236), box(701, 959, 180, 236)], search: sb(975, 1408, 200, 236) };
    expect(judge(m, 1440)).toEqual([]);
  });

  it("rejects three rows and a stray rule at desktop width", () => {
    const m = { ...base, fieldBorders: [0, 1], fields: [box(32, 669, 180, 236), box(701, 959, 260, 316)], search: sb(1168, 1408, 330, 366) };
    const fails = judge(m, 1440);
    expect(fails.some((f: string) => f.includes("left rule"))).toBe(true);
    expect(fails.some((f: string) => f.includes("different lines"))).toBe(true);
    expect(fails.some((f: string) => f.includes("search is not on the groups' line"))).toBe(true);
  });

  it("accepts a clean wrap below the one-line width: the search alone on a second line, on both edges", () => {
    const r = { ...box(32, 1232, 400, 500), width: 1200 };
    const m = { ...base, row: r, header: box(32, 1232, 178, 290), fields: [box(32, 669, 178, 235), box(693, 1227, 178, 235)], search: sb(32, 1232, 247, 287) };
    expect(judge(m, 1264, true)).toEqual([]);
  });

  it("rejects a search stranded at the right edge of its own line", () => {
    const r = { ...box(32, 1232, 400, 500), width: 1200 };
    const m = { ...base, row: r, header: box(32, 1232, 178, 290), fields: [box(32, 669, 178, 235), box(693, 1227, 178, 235)], search: sb(1052, 1232, 247, 287) };
    expect(judge(m, 1264, true).some((f: string) => f.includes("wrapped search starts"))).toBe(true);
  });

  it("long names at desktop width: the search beside the groups or alone below them on the left edge, never stranded", () => {
    const fields = [box(32, 669, 178, 235), box(701, 1235, 178, 235)];
    const below = { ...base, header: box(32, 1408, 178, 290), fields, search: sb(32, 1408, 247, 287) };
    expect(judge(below, 1440, true)).toEqual([]);
    expect(judge(below, 1440, false).some((f: string) => f.includes("not on the groups' line"))).toBe(true);
    const beside = { ...base, fields, search: sb(1267, 1408, 196, 236) };
    expect(judge(beside, 1440, true)).toEqual([]);
    const stranded = { ...below, search: sb(1228, 1408, 247, 287) };
    expect(judge(stranded, 1440, true).some((f: string) => f.includes("wrapped search starts"))).toBe(true);
  });

  it("rejects a register whose text is cut off, by a fraction of a pixel too", () => {
    const fields = [box(32, 669, 178, 235), box(701, 1235, 178, 235)];
    const registers = [
      { label: "Ergebnis", shown: 636.8, needed: 636.8 },
      { label: "Rahmen", shown: 534.2, needed: 534.6 },
    ];
    const m = { ...base, fields, search: sb(1267, 1408, 196, 236), registers };
    expect(judge(m, 1440, true)).toEqual(["the Rahmen register is cut off (534.2 px shown, 534.6 px of text)"]);
    expect(judge({ ...m, registers: registers.slice(0, 1) }, 1440, true)).toEqual([]);
  });

  it("rejects a search whose placeholder is clipped", () => {
    const m = { ...base, fields: [box(32, 669, 178, 235), box(681, 1215, 178, 235)], search: sb(1252, 1408, 196, 236), clip: { inner: 127, needed: 150.2 } };
    expect(judge(m, 1440, true).some((f: string) => f.includes("placeholder is clipped"))).toBe(true);
  });

  it("allows the long-name header three left-aligned lines at tablet width, the demo header two", () => {
    const row = { ...box(24, 744, 400, 500), width: 720 };
    const three = { ...base, row, header: box(24, 744, 170, 350), fields: [box(24, 661, 170, 226), box(24, 559, 239, 295)], search: sb(24, 744, 308, 348) };
    expect(judge(three, 768, true)).toEqual([]);
    expect(judge(three, 768, false).some((f: string) => f.includes("lines, 2 at most"))).toBe(true);
  });

  it("pairs Rahmen and the search on the second line at tablet width, two lines at most", () => {
    const row = { ...box(24, 744, 400, 500), width: 720 };
    const ok = { ...base, row, header: box(24, 744, 170, 290), fields: [box(24, 661, 170, 226), box(24, 559, 239, 295)], search: sb(584, 744, 255, 295) };
    expect(judge(ok, 768, true)).toEqual([]);
    const three = { ...ok, search: sb(24, 744, 310, 350) };
    expect(judge(three, 768).some((f: string) => f.includes("lines, 2 at most"))).toBe(true);
  });
});
