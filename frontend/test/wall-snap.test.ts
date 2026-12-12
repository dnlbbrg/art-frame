import { describe, expect, it } from "vitest";
import { snapCorner, snapMove, type SnapContext } from "../src/views/wall/snap";
import { History } from "../src/views/wall/history";

const ctx = (over: Partial<SnapContext> = {}): SnapContext => ({ others: [], slots: [], threshold: { x: 0.005, y: 0.008 }, ...over });

describe("snapping", () => {
  it("pulls an edge onto another frame's edge and lights a guide", () => {
    const other = { x: 0.2, y: 0.2, w: 0.1, h: 0.2 };
    const r = snapMove({ x: 0.2032, y: 0.5, w: 0.1, h: 0.2 }, ctx({ others: [other] }));
    expect(r.rect.x).toBeCloseTo(0.2, 6);
    expect(r.guides).toContainEqual(expect.objectContaining({ kind: "line", axis: "x", pos: 0.2 }));
  });

  it("snaps the centre to the photo's vertical centre", () => {
    const r = snapMove({ x: 0.4503, y: 0.5, w: 0.1, h: 0.2 }, ctx());
    expect(r.rect.x + r.rect.w / 2).toBeCloseTo(0.5, 6);
  });

  it("does not move when nothing is near, and slot guides are dashed", () => {
    const far = snapMove({ x: 0.3, y: 0.5, w: 0.1, h: 0.2 }, ctx({ others: [{ x: 0.7, y: 0.1, w: 0.1, h: 0.2 }] }));
    expect(far.rect).toEqual({ x: 0.3, y: 0.5, w: 0.1, h: 0.2 });
    expect(far.guides).toEqual([]);
    const slot = snapMove({ x: 0.1, y: 0.2506, w: 0.1, h: 0.2 }, ctx({ slots: [{ x: 0.6, y: 0.25, w: 0.1, h: 0.2 }] }));
    expect(slot.guides[0]).toMatchObject({ kind: "line", axis: "y", dashed: true });
  });

  it("repeats the gap two other frames keep between them", () => {
    const a = { x: 0.1, y: 0.2, w: 0.1, h: 0.2 };
    const b = { x: 0.3, y: 0.2, w: 0.1, h: 0.2 }; // gap 0.1
    const r = snapMove({ x: 0.5025, y: 0.2, w: 0.1, h: 0.2 }, ctx({ others: [a, b] }));
    expect(r.rect.x).toBeCloseTo(0.5, 6);
    expect(r.guides.some((g) => g.kind === "gap" && g.axis === "x")).toBe(true);
  });

  it("snaps a dragged corner and keeps the aspect", () => {
    const other = { x: 0.5, y: 0.1, w: 0.1, h: 0.2 };
    const r = snapCorner({ x: 0.3, y: 0.3 }, { x: 0.4994, y: 0.5 }, 1.88, ctx({ others: [other] }));
    expect(r.width).toBeCloseTo(0.2, 4);
    expect(snapCorner({ x: 0.3, y: 0.3 }, { x: 0.45, y: 0.6 }, 1.88, ctx()).width).toBeCloseTo(0.15, 6);
  });
});

describe("history", () => {
  it("undoes and redoes, drops redo on a new change and keeps 50 steps", () => {
    const h = new History<number>();
    h.record(1);
    h.record(2);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(1);
    expect(h.undo(1)).toBeUndefined();
    expect(h.redo(1)).toBe(2);
    h.record(5);
    expect(h.canRedo).toBe(false);
    const big = new History<number>(50);
    for (let i = 0; i < 80; i++) big.record(i);
    let steps = 0;
    for (let v: number | undefined = big.undo(0); v !== undefined; v = big.undo(v)) steps += 1;
    expect(steps).toBe(50);
  });
});
