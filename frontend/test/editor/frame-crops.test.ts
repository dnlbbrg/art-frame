import { describe, expect, it } from "vitest";
import type { FrameEntry } from "../../src/api/contract";
import { colorsFor, frameLook, SIZE_CLASSES, type FrameGen } from "../../src/data/frame-specs";
import { boxIn, cropCornersO, cropRatio, dimsO, FRAME_PX, solve, type Geo, type Rect } from "../../src/editor/geometry";
import { defaultRecipe, type Aspect, type Fit } from "../../src/editor/recipe";
import { stageFrame, studioTargets } from "../../src/editor/targets";

/**
 * Every frame the editor can crop for: both generations, every size, the factory frame and a swapped one, all four
 * mountings. For each, every photo shape, quarter turn, fit, crop shape, mat and a straightened photo: the crop has
 * the shape of the picture area inside the mat (or the chosen one under Einpassen), lies on the photo only and sits
 * inside the picture area.
 */
const MOUNTINGS = [0, 90, 180, 270] as const;
const PHOTOS: [string, number, number][] = [
  ["landscape", 4000, 3000],
  ["portrait", 3000, 4000],
  ["panorama", 6000, 2000],
  ["square", 3000, 3000],
];
const FITS: { fit: Fit; shape: "frame" | "original" }[] = [
  { fit: "cover", shape: "frame" },
  { fit: "contain", shape: "frame" },
  { fit: "contain", shape: "original" },
];

const frame = (gen: FrameGen, size: string, color: string, mounting: number): FrameEntry =>
  ({ info: { device_id: "AA0000000009", name: "Testrahmen", generation: gen, mounting, size_class: size, size_class_set: true, frame_color: color, mat_percent: 0 } }) as unknown as FrameEntry;

/** The picture area inside a mat of `pct` percent of the shorter side (the engine's rectFor). */
const inset = (w: number, h: number, pct: number): Rect => {
  const m = (pct / 100) * Math.min(w, h);
  return { x: m, y: m, w: w - 2 * m, h: h - 2 * m };
};

const frames = ([1, 2] as FrameGen[]).flatMap((gen) => SIZE_CLASSES[gen].flatMap((size) => colorsFor(gen).flatMap((color) => MOUNTINGS.map((mounting) => ({ gen, size, color, mounting })))));

describe("editor crops for every frame", () => {
  it("covers both generations, every size, both frame kinds and all four mountings", () => {
    expect(frames).toHaveLength(2 * 3 * 2 * 4);
  });

  it.each(frames)("Gen $gen $size in, $color, mounted at $mounting degrees: crops in the frame's orientation", ({ gen, size, color, mounting }) => {
    const entry = frame(gen, size, color, mounting);
    const { targets } = studioTargets([entry], [entry.info.device_id]);
    const target = targets.find((x) => x.id === entry.info.device_id)!;
    const landscape = mounting % 180 !== 0;
    expect(target.orient).toBe(landscape ? "landscape" : "portrait");
    const key: Aspect = target.orient === "portrait" ? "3:4" : "4:3";
    const [sw, sh] = FRAME_PX[key];
    expect(sw > sh).toBe(landscape);

    // the frame drawn around the screen: its window lies on the screen and fills it on one side
    const look = frameLook(entry.info);
    expect(look).toMatchObject({ gen, size, color, orientation: target.orient });
    const st = stageFrame(look, sw, sh);
    expect(st.holeW).toBeLessThanOrEqual(sw + 1e-6);
    expect(st.holeH).toBeLessThanOrEqual(sh + 1e-6);
    expect(Math.max(st.holeW / sw, st.holeH / sh)).toBeCloseTo(1, 6);
    expect(st.w).toBeGreaterThanOrEqual(st.holeW);
    expect(st.h).toBeGreaterThanOrEqual(st.holeH);
    if (color !== "other") expect(st.holeW > st.holeH).toBe(landscape);

    const bad: string[] = [];
    for (const [shape, pw, ph] of PHOTOS)
      for (let q = 0; q < 4; q += 1)
        for (const { fit, shape: cropShape } of FITS)
          for (const mat of [0, 8])
            for (const angle of [0, 7]) {
              const rec = defaultRecipe();
              Object.assign(rec, { q, angle, fit });
              if (cropShape === "original") rec.crops[key] = { cx: 0.5, cy: 0.5, z: 1, ar: "original" };
              const g: Geo = { w: pw, h: ph, rec };
              const pic = inset(sw, sh, mat);
              const ratio = cropRatio(g, key);
              const box = cropShape === "frame" ? pic : boxIn(pic, ratio);
              const sol = solve(g, key, box);
              const [Wo, Ho] = dimsO(g);
              const corners = cropCornersO(g, sol.c, sol.s, angle, box.w, box.h);
              const label = `${shape} q${q} ${fit}/${cropShape} mat${mat} angle${angle}`;
              if (!corners.every(([x, y]) => x > -0.6 && y > -0.6 && x < Wo + 0.6 && y < Ho + 0.6)) bad.push(`${label}: crop leaves the photo`);
              // the frame's shape fills the picture area (a mat is an equal border, so it changes the aspect); another shape sits in it
              const want = cropShape === "frame" ? pic.w / pic.h : ratio;
              if (Math.abs(box.w / box.h - want) > 1e-6) bad.push(`${label}: crop aspect ${box.w / box.h} is not ${want}`);
              if (fit === "cover" && Math.abs(ratio - sw / sh) > 1e-9) bad.push(`${label}: Füllen crops at ${ratio}, the frame is ${sw / sh}`);
              if (cropShape === "original" && Math.abs(ratio - Wo / Ho) > 1e-9) bad.push(`${label}: Original crops at ${ratio}, the turned photo is ${Wo / Ho}`);
              if (box.x < pic.x - 1e-6 || box.y < pic.y - 1e-6 || box.x + box.w > pic.x + pic.w + 1e-6 || box.y + box.h > pic.y + pic.h + 1e-6) bad.push(`${label}: crop outside the picture area`);
            }
    expect(bad).toEqual([]);
  });
});
