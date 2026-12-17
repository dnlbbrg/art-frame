// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/editor/strings";
import { defaultRecipe, fromV2, toV2 } from "../../src/editor/recipe";
import { mountRig, settle, stubStudioEnvironment } from "../support/editor-rig";

beforeEach(stubStudioEnvironment);
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("saving a deep zoom", () => {
  it.each(["landscape", "portrait"])("stores the crop the stage shows for a %s frame when the original is larger than the display copy", async (target) => {
    // a 1600 x 1200 original shown through a 400 x 300 display copy: the upscale limit is measured on the original
    const rig = await mountRig({ natural: [400, 300], orig: [1600, 1200], forIds: [] });
    rig.d.setTarget(target);
    const limit = rig.d.solve().sMax / rig.d.solve().sFill0;
    expect(limit).toBeGreaterThan(2.5);
    rig.d.zoomTo(2);
    await rig.$("#btnSaveMain").click();
    await settle();
    expect(rig.saves).toHaveLength(1);
    const key = rig.d.S.target === "portrait" ? "3:4" : "4:3";
    expect(fromV2(rig.saves[0]!, 1600, 1200).crops[key]!.z).toBeCloseTo(2, 2);
  });
});

describe("saving a free crop of an extreme photo", () => {
  it.each([
    ["a 6:1 panorama", [1200, 200]],
    ["a 1:6 strip", [200, 1200]],
  ] as const)("keeps the ratio of %s inside the range the server accepts", async (_name, natural) => {
    const rig = await mountRig({ natural: [...natural] });
    rig.d.setFit("contain");
    rig.d.setShape("free");
    const key = rig.d.S.target === "portrait" ? "3:4" : "4:3";
    const ratio = rig.d.S.rec.crops[key].ratio;
    expect(ratio).toBeGreaterThanOrEqual(0.2);
    expect(ratio).toBeLessThanOrEqual(5);
    rig.$("#btnSaveMain").click();
    await settle();
    expect(rig.saves[0]!.crops[key]!.ratio).toBe(ratio);
  });

  it("clamps a stored ratio from an older draft when it goes on the wire", () => {
    const rec = { ...defaultRecipe(), fit: "contain" as const };
    rec.crops["3:4"] = { cx: 0.5, cy: 0.5, z: 1, ar: "free", ratio: 6 };
    rec.crops["4:3"] = { cx: 0.5, cy: 0.5, z: 1, ar: "free", ratio: 0.1 };
    const v2 = toV2({ w: 1200, h: 200, rec });
    expect(v2.crops["3:4"]!.ratio).toBe(5);
    expect(v2.crops["4:3"]!.ratio).toBe(0.2);
  });
});
