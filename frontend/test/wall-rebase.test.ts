import { describe, expect, it } from "vitest";
import type { Placement } from "../src/api/contract";
import { rebaseDraft, samePlacements, type DraftBase } from "../src/views/wall/wall-rebase";

const at = (id: string, x: number, y = 0.3): Placement => ({ device_id: id, x, y, width: 0.12, rotation: 0 });
const base = (placements: Placement[], over: Partial<DraftBase> = {}): DraftBase => ({ placements, backgroundId: "wall", mm: 3000, ...over });

describe("a draft meets a place that changed on the server", () => {
  const a = at("A", 0.1);
  const b = at("B", 0.5);

  it("an unchanged place leaves the draft alone", () => {
    expect(rebaseDraft(base([a, b]), [at("A", 0.2), b], base([a, b]))).toEqual({ kind: "same" });
  });

  it("a frame hung there meanwhile is added, and one moved here keeps the draft's position", () => {
    const c = at("C", 0.8);
    const result = rebaseDraft(base([a, b]), [at("A", 0.2), b], base([a, b, c]));
    expect(result).toEqual({ kind: "merge", placements: [at("A", 0.2), b, c] });
  });

  it("a frame the server moved follows when the draft did not touch it, and one removed there goes", () => {
    const result = rebaseDraft(base([a, b]), [a, b], base([at("A", 0.3)]));
    expect(result).toEqual({ kind: "merge", placements: [at("A", 0.3)] });
  });

  it("a frame removed in the draft stays removed", () => {
    const result = rebaseDraft(base([a, b]), [a], base([a, at("B", 0.6)]));
    expect(result).toEqual({ kind: "merge", placements: [a] });
  });

  it("a new photo or a new scale starts the draft over, a scale within half a percent does not", () => {
    expect(rebaseDraft(base([a]), [a], base([a], { backgroundId: "other" }))).toEqual({ kind: "reset" });
    expect(rebaseDraft(base([a]), [a], base([a], { mm: 4000 }))).toEqual({ kind: "reset" });
    expect(rebaseDraft(base([a], { mm: null }), [a], base([a], { mm: 4000 }))).toEqual({ kind: "reset" });
    expect(rebaseDraft(base([a]), [a], base([a], { mm: 3010 }))).toEqual({ kind: "same" });
  });
});

describe("samePlacements", () => {
  it("compares position, width and rotation within a rounding error", () => {
    expect(samePlacements([at("A", 0.1)], [at("A", 0.1 + 1e-9)])).toBe(true);
    expect(samePlacements([at("A", 0.1)], [at("A", 0.11)])).toBe(false);
    expect(samePlacements([at("A", 0.1)], [at("B", 0.1)])).toBe(false);
    expect(samePlacements([at("A", 0.1)], [])).toBe(false);
  });
});
