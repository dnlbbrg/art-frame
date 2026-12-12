// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { clearDraft, DRAFT_HISTORY, DRAFT_MAX_AGE_MS, historyTail, pruneDrafts, readDraft, writeDraft } from "../../src/editor/drafts";
import { cropSize, zoomForSize, type Geo } from "../../src/editor/geometry";
import { defaultRecipe, fromV2, toV2 } from "../../src/editor/recipe";

describe("local drafts", () => {
  it("survive a reload and go away on clear or when too old", () => {
    const rec = { ...defaultRecipe(), angle: 2.5 };
    writeDraft("img1", { rec, baseRev: 3, at: 1000 });
    expect(readDraft("img1")).toEqual({ rec, baseRev: 3, at: 1000 });
    clearDraft("img1");
    expect(readDraft("img1")).toBeNull();
    writeDraft("old", { rec, baseRev: 0, at: 0 });
    writeDraft("new", { rec, baseRev: 0, at: DRAFT_MAX_AGE_MS });
    pruneDrafts(DRAFT_MAX_AGE_MS + 1);
    expect(readDraft("old")).toBeNull();
    expect(readDraft("new")).not.toBeNull();
  });
});

describe("draft undo history", () => {
  it("keeps the last 50 steps with the position, and survives a reload", () => {
    const steps = Array.from({ length: 120 }, (_, i) => i);
    expect(historyTail(steps, 119)).toEqual({ hist: steps.slice(70), hi: 49 });
    expect(historyTail(steps, 10)).toEqual({ hist: steps.slice(10, 10 + DRAFT_HISTORY), hi: 0 });
    expect(historyTail([0, 1, 2], 1)).toEqual({ hist: [0, 1, 2], hi: 1 });
    const rec = defaultRecipe();
    const hist = [{ rec, label: "Start", tool: "crop", target: "3:4" }];
    writeDraft("img2", { rec, baseRev: 2, at: 5, hist, hi: 0 });
    expect(readDraft("img2")).toMatchObject({ baseRev: 2, hist, hi: 0 });
  });
});

describe("Einpassung in the recipe", () => {
  it("round trips fit, background and a free crop aspect through v2", () => {
    const rec = { ...defaultRecipe(), fit: "contain" as const, bg: "red" as const };
    rec.crops["3:4"] = { cx: 0.4, cy: 0.5, z: 1.5, ar: "free", ratio: 1.25 };
    const v2 = toV2({ w: 1200, h: 800, rec });
    expect(v2.finish).toMatchObject({ fit: "contain", background: "red" });
    expect(v2.crops["3:4"]).toMatchObject({ ar: "free", ratio: 1.25 });
    const back = fromV2(v2, 1200, 800);
    expect(back.fit).toBe("contain");
    expect(back.bg).toBe("red");
    expect(back.crops["3:4"]).toMatchObject({ ar: "free", ratio: 1.25 });
    expect(back.crops["3:4"]!.z).toBeCloseTo(1.5, 3);
  });
  it("sizes an Original crop by the photo's aspect, not the frame's", () => {
    const rec = { ...defaultRecipe(), fit: "contain" as const };
    rec.crops["3:4"] = { cx: 0.5, cy: 0.5, z: 1, ar: "original" };
    const g: Geo = { w: 1200, h: 800, rec };
    // the whole 3:2 photo fits: the crop is the full width
    expect(cropSize(g, "3:4").size).toBeCloseTo(1, 3);
    expect(zoomForSize(g, "3:4", 0.5)).toBeCloseTo(2, 3);
  });
});
