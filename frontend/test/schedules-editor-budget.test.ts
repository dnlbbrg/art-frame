import { describe, expect, it } from "vitest";
import type { Rotation } from "../src/api/contract";
import "../src/views/schedules/strings";
import { editorBudget, type EditorBudgetInput, fittingIntervalFor, intervalWording } from "../src/views/schedules/logic";
import { at, rot } from "./support/schedules-logic-fixtures";
import { times, window } from "./support/rules";

describe("editor budget: one day total", () => {
  const frame = (patch: Partial<Rotation> = {}): Rotation => rot({ target_id: "F1", interval_minutes: 180, ...patch });
  const input = (used: number, projected: number | null, patch: Partial<EditorBudgetInput> = {}): EditorBudgetInput => ({
    usage: { used_today: used, share: 5000, projected },
    rotations: [],
    places: [],
    draft: frame(),
    editing: null,
    ...patch,
  });
  // Noon: a new 3 h schedule from 0:00 still changes at 15:00, 18:00 and 21:00, 4 requests each.
  const noon = at(12);

  it("0 %: no pace yet, the plan is the day total", () => {
    const b = editorBudget(input(0, 0), noon);
    expect(b.forecast).toBe(30);
    expect(b.fills).toEqual({ used: 0, others: 0, mine: 32 });
    expect(b.level).toBe("ok");
    expect(b.blocked).toBe(false);
    expect(b.runOut).toBeNull();
  });

  it("28 %: today's pace plus what this schedule adds today, fills summing to the forecast", () => {
    const b = editorBudget(input(1400, 2900), noon);
    expect(b.forecast).toBe(2910);
    expect(b.fills).toEqual({ used: 1400, others: 1500, mine: 12 });
    expect(b.fills.used + b.fills.others + b.fills.mine).toBe(2912);
    expect(b.mine).toBe(32);
    expect(b.level).toBe("ok");
    expect(b.blocked).toBe(false);
  });

  it("an unchanged saved schedule reads the same total as Settings", async () => {
    const { projection } = await import("../src/views/schedules/logic");
    const saved = frame({ id: "r9" });
    const b = editorBudget(input(1400, 2908, { rotations: [saved], draft: saved, editing: saved }), noon);
    expect(b.forecast).toBe(projection(1400, 5000, 2908, noon)!.value);
    expect(b.fills.mine).toBe(0);
  });

  it("86 %: tight below the share, over past it with the run out time", () => {
    const tight = editorBudget(input(4300, 4400), noon);
    expect(tight.level).toBe("tight");
    expect(tight.forecast).toBe(4410);
    const over = editorBudget(input(4300, 5600), noon);
    expect(over.level).toBe("over");
    expect(over.forecast).toBe(5610);
    expect(over.runOut).not.toBeNull();
    expect(over.blocked, "this draft adds requests to a day past the share").toBe(true);
  });

  it("100 %: spent, the plan is over the share and saving waits", () => {
    const b = editorBudget(input(5000, 5000), noon);
    expect(b.level).toBe("over");
    expect(b.runOut).toBeNull();
    expect(b.blocked).toBe(true);
  });

  it("over the share without this draft's help does not block saving", () => {
    // A morning window: nothing of it is left at noon.
    const draft = frame(times(window([0, 1, 2, 3, 4, 5, 6], "07:00", "10:00")));
    const b = editorBudget(input(4300, 5600, { draft }), noon);
    expect(b.level).toBe("over");
    expect(b.fills.mine).toBe(0);
    expect(b.blocked).toBe(false);
  });

  it("a paused draft adds nothing", () => {
    const b = editorBudget(input(1400, 2900, { draft: frame({ enabled: false }) }), noon);
    expect(b.fills.mine).toBe(0);
    expect(b.forecast).toBe(2900);
  });

  it("takes the backend preview when it plans more than the local estimate", () => {
    expect(editorBudget(input(0, null, { preview: 800 }), noon).forecast).toBe(800);
  });

  it("finds the interval that fits, or none", () => {
    const busy = input(4900, 4900, { draft: frame({ interval_minutes: 15 }) });
    expect(editorBudget(busy, noon).blocked).toBe(true);
    const fit = fittingIntervalFor(busy, noon, 15);
    expect(fit).not.toBeNull();
    expect(editorBudget({ ...busy, draft: { ...busy.draft, interval_minutes: fit! } }, noon).blocked).toBe(false);
    expect(editorBudget({ ...busy, draft: { ...busy.draft, interval_minutes: fit! - 5 } }, noon).blocked).toBe(true);
    expect(fittingIntervalFor(input(5000, 5000), noon)).toBeNull();
  });
});

describe("interval wording for a budget fix", () => {
  const cases: [number, string, number][] = [
    [15, "minutes", 15],
    [55, "minutes", 55],
    [60, "hours", 1],
    [290, "minutes", 290],
    [480, "hours", 8],
    [720, "hours", 12],
    [1380, "hours", 23],
    [1435, "minutes", 1435],
    [1440, "day", 1],
  ];
  for (const [min, unit, value] of cases) {
    it(`${min} min reads as ${value} ${unit}`, () => expect(intervalWording(min)).toEqual({ unit, value }));
  }
});
