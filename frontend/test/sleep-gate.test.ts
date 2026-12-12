import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { spanText } from "../src/views/schedules/sleep-logic";
// @ts-expect-error plain ESM script without types
import * as gate from "../lab/gates/sleep.mjs";

const src = join(__dirname, "../src");
const rules = gate.RULES as [string, string, (s: unknown) => string[], (s: unknown) => object][];
beforeAll(() => setLanguage("de", "24"));

describe("sleep gate: one proof per rule", () => {
  it("carries the 23 schedule rules and the four sheet rules", () => {
    expect(rules.filter(([, name]) => name.startsWith("schedule ")).map(([id]) => id)).toHaveLength(23);
    const sheet = ["sheet footer", "side sheet", "now line", "sheet actions"];
    expect(rules.filter(([, name]) => sheet.includes(name)).map(([, name]) => name)).toEqual(sheet);
  });

  it("the clean snapshot passes every rule", () => {
    expect(gate.judge(gate.CLEAN)).toEqual([]);
  });

  it.each(rules.map((r) => [r[0], r]))("%s passes the clean snapshot and fails its broken one", (_id, [, , check, broken]) => {
    expect(check(gate.CLEAN)).toEqual([]);
    expect(check({ ...gate.CLEAN, ...broken(gate.CLEAN) }).length).toBeGreaterThan(0);
  });

  it("prove() holds for the snapshot and the source rules", () => {
    expect(gate.prove()).toEqual([]);
  });

  it("the source rules pass the real sleep files", () => {
    expect(gate.checkSource(src)).toEqual([]);
  });

  it("the new sheet rule also judges the stored plan sheet", () => {
    const [, , check] = rules.find(([id]) => id === "new-sheet-actions")!;
    const stored = (labels: string[]) => ({ ...gate.CLEAN, sheet: { kind: "edit", labels, heading: "", emptyAboveFooter: 0 } });
    expect(check(stored(["Ruhezeit löschen", "Fertig"]))).toEqual([]);
    expect(check(stored(["Abbrechen", "Fertig"])).length).toBe(2);
  });

  it("span: a longer runtime never shows a smaller low end over 1 to 1500 days", () => {
    const unit: Record<string, number> = { Tage: 1, Tag: 1, Wochen: 7, Woche: 7, Monate: 30, Monat: 30, Jahre: 365, Jahr: 365 };
    const spans = Array.from({ length: 1500 }, (_, i) => {
      const days = i + 1;
      const m = /(\d+) (\p{L}+)/u.exec(spanText(days, null))!;
      return { days, low: Number(m[1]) * unit[m[2]!]! };
    });
    const [, , check] = rules.find(([id]) => id === "span")!;
    expect(check({ ...gate.CLEAN, spans })).toEqual([]);
  });
});
