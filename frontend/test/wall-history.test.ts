import { describe, expect, it } from "vitest";
import { History } from "../src/views/wall/history";

describe("wall history", () => {
  it("undoes and redoes snapshots in order", () => {
    const h = new History<string>();
    expect(h.canUndo).toBe(false);
    h.record("a");
    h.record("b");
    expect(h.canUndo).toBe(true);
    expect(h.undo("c")).toBe("b");
    expect(h.undo("b")).toBe("a");
    expect(h.undo("a")).toBeUndefined();
    expect(h.canRedo).toBe(true);
    expect(h.redo("a")).toBe("b");
    expect(h.redo("b")).toBe("c");
    expect(h.redo("c")).toBeUndefined();
  });

  it("drops the redo branch when a new change is recorded", () => {
    const h = new History<number>();
    h.record(1);
    h.undo(2);
    expect(h.canRedo).toBe(true);
    h.record(3);
    expect(h.canRedo).toBe(false);
  });

  it("keeps only the newest steps up to the limit", () => {
    const h = new History<number>(3);
    for (const n of [1, 2, 3, 4, 5]) h.record(n);
    expect([h.undo(6), h.undo(5), h.undo(4), h.undo(3)]).toEqual([5, 4, 3, undefined]);
  });

  it("forgets everything on clear", () => {
    const h = new History<number>();
    h.record(1);
    h.undo(2);
    h.clear();
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });
});
