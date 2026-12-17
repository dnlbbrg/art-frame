// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/editor/strings";
import { fakeGl, mountRig, settle, stubStudioEnvironment } from "../support/editor-rig";

beforeEach(stubStudioEnvironment);
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A 2D context that holds red pixels and records what is written back to the blur canvas. */
function fakeContext(written: Uint8ClampedArray[]): unknown {
  return {
    setTransform() {},
    drawImage() {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(Array.from({ length: w * h }, () => [255, 0, 0, 255]).flat()) }),
    putImageData: (img: { data: Uint8ClampedArray }) => written.push(img.data),
  };
}

/** The stage canvas gets a WebGL context so the editor draws, the blur canvas a 2D one; every other canvas has none. */
function onlyBlurCanvas(written: Uint8ClampedArray[]): void {
  const { gl } = fakeGl();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string) {
    if (kind === "2d" && this.id === "fitBlur") return fakeContext(written);
    return kind === "webgl2" && this.id === "gl" ? gl : null;
  } as never);
}

describe("the blurred background of Einpassen", () => {
  it("shows the photo with its light and colour changes, as the frame blurs it", async () => {
    const written: Uint8ClampedArray[] = [];
    onlyBlurCanvas(written);
    const r = await mountRig();
    r.d.setFit("contain");
    r.d.setTone("saturation", -100);
    await settle();
    const last = written.at(-1)!;
    expect(last.length).toBeGreaterThan(0);
    for (let i = 0; i < last.length; i += 4) expect([last[i], last[i + 1], last[i + 2]]).toEqual([76, 76, 76]);
  });

  it("draws the background again when the tone changes", async () => {
    const written: Uint8ClampedArray[] = [];
    onlyBlurCanvas(written);
    const r = await mountRig();
    r.d.setFit("contain");
    await settle();
    const before = written.length;
    r.d.setTone("warmth", 40);
    await settle();
    expect(written.length).toBeGreaterThan(before);
  });
});
