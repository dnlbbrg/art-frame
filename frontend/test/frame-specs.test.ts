import { describe, expect, it } from "vitest";
import { colorsFor, FACTORY_COLOR, FRAME_SPECS, frameGeometry, frameLook, longestSide, SIZE_CLASSES, takesUpload, viewScale } from "../src/data/frame-specs";

const fourFrames = [
  frameLook({ generation: 1, mounting: 90 }),
  frameLook({ generation: 1, mounting: 0 }),
  frameLook({ generation: 2, mounting: 270 }),
  frameLook({ generation: 2, mounting: 270 }),
];

describe("frame specs", () => {
  it("every size class has outer, window and face in mm", () => {
    for (const gen of [1, 2] as const) {
      for (const size of SIZE_CLASSES[gen]) {
        const spec = FRAME_SPECS[gen][size]!;
        expect(spec.outer[0]).toBeGreaterThan(spec.window[0]);
        expect(spec.outer[1]).toBeGreaterThan(spec.window[1]);
        expect(spec.face).toBeGreaterThan(0);
      }
    }
  });

  it("Gen 2 face equals half of outer minus window on both axes", () => {
    for (const size of SIZE_CLASSES[2]) {
      const { outer, window, face } = FRAME_SPECS[2][size]!;
      expect((outer[0] - window[0]) / 2).toBe(face);
      expect((outer[1] - window[1]) / 2).toBe(face);
    }
  });

  it("portrait swaps outer and window", () => {
    expect(frameGeometry(1, "13.3", "landscape")).toMatchObject({ w: 410, h: 310, windowW: 266, windowH: 198 });
    expect(frameGeometry(1, "13.3", "portrait")).toMatchObject({ w: 310, h: 410, windowW: 198, windowH: 266 });
  });

  it("7.3 exists only for Gen 1 and 7.1 only for Gen 2", () => {
    expect(SIZE_CLASSES[1]).toContain("7.3");
    expect(SIZE_CLASSES[1]).not.toContain("7.1");
    expect(SIZE_CLASSES[2]).toContain("7.1");
    expect(SIZE_CLASSES[2]).not.toContain("7.3");
  });

  it("offers each generation its own factory colour or a swapped frame, never the other generation's colour", () => {
    expect(colorsFor(1)).toEqual(["black", "other"]);
    expect(colorsFor(2)).toEqual(["walnut", "other"]);
    expect(FACTORY_COLOR).toEqual({ 1: "black", 2: "walnut" });
  });

  it("a swapped frame is an outline right around the picture: no face, no Gen 1 board, no Gen 2 bevel", () => {
    expect(frameGeometry(1, "13.3", "landscape", "other")).toMatchObject({ w: 266, h: 198, windowW: 266, windowH: 198, face: 0, board: false });
    expect(frameGeometry(2, "13.3", "portrait", "other")).toMatchObject({ w: 201, h: 269, windowW: 201, windowH: 269, face: 0, board: false, stepped: false });
    expect(frameGeometry(2, "13.3", "landscape")).toMatchObject({ stepped: true });
  });

  it("longestSide of four 13.3 frames is 410", () => {
    expect(longestSide(fourFrames)).toBe(410);
    expect(viewScale(96, fourFrames)).toBeCloseTo(96 / 410);
  });

  it("resolves an unset record to 13.3 in and the factory frame, and says the size is assumed", () => {
    expect(frameLook({ generation: 2, mounting: 270 })).toEqual({ gen: 2, size: "13.3", color: "walnut", orientation: "landscape", sizeAssumed: true });
    expect(frameLook({ generation: 1, mounting: 0, size_class: "7.3", size_class_set: true, frame_color: "walnut" })).toEqual({
      gen: 1,
      size: "7.3",
      color: "black",
      orientation: "portrait",
      sizeAssumed: false,
    });
  });

  it("only 7.1 and 13.3 in panels take the 3 : 4 upload", () => {
    expect(["7.1", "7.3", "13.3", "31.5"].filter((s) => takesUpload(s as never))).toEqual(["7.1", "13.3"]);
  });
});
