// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/editor/strings";
import { Renderer } from "../../src/editor/gl";
import { fakeGl, mountRig, settle, stubStudioEnvironment } from "../support/editor-rig";

const count = (calls: string[], name: string): number => calls.filter((c) => c === name).length;
const lose = (cv: HTMLCanvasElement): Event => {
  const e = new Event("webglcontextlost", { cancelable: true });
  cv.dispatchEvent(e);
  return e;
};

describe("the renderer when the browser drops the graphics context", () => {
  it("stops drawing, lets the browser restore it, and uploads the picture again once it is back", () => {
    const { gl, calls } = fakeGl();
    const cv = document.createElement("canvas");
    vi.spyOn(cv, "getContext").mockReturnValue(gl as never);
    const r = new Renderer(cv);
    const seen: boolean[] = [];
    r.onContextLost = (lost) => seen.push(lost);
    const img = document.createElement("canvas");
    r.upload(img);
    expect(r.ready).toBe(true);
    const textures = count(calls, "createTexture");

    const e = lose(cv);
    expect(e.defaultPrevented).toBe(true);
    expect(r.ready).toBe(false);

    cv.dispatchEvent(new Event("webglcontextrestored"));
    expect(r.ready).toBe(true);
    expect(count(calls, "createTexture")).toBeGreaterThan(textures);
    expect(count(calls, "texImage2D:photo")).toBe(2);
    expect(seen).toEqual([true, false]);
  });

  it("stays lost when the context fails again while it is rebuilt", () => {
    const { gl } = fakeGl();
    const cv = document.createElement("canvas");
    vi.spyOn(cv, "getContext").mockReturnValue(gl as never);
    const r = new Renderer(cv);
    r.upload(document.createElement("canvas"));
    lose(cv);
    const failing = vi.spyOn(r as unknown as { init: () => void }, "init").mockImplementation(() => {
      throw new Error("shader");
    });
    cv.dispatchEvent(new Event("webglcontextrestored"));
    expect(r.ready).toBe(false);
    failing.mockRestore();
    cv.dispatchEvent(new Event("webglcontextrestored"));
    expect(r.ready).toBe(true);
  });

  it("stops listening before it gives the context back on dispose", () => {
    const { gl, calls } = fakeGl();
    const cv = document.createElement("canvas");
    vi.spyOn(cv, "getContext").mockReturnValue(gl as never);
    const r = new Renderer(cv);
    const told = vi.fn();
    r.onContextLost = told;
    r.dispose();
    expect(calls).toContain("loseContext");
    lose(cv);
    expect(told).not.toHaveBeenCalled();
  });
});

describe("the editor when the graphics context is lost", () => {
  beforeEach(stubStudioEnvironment);
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("says the preview is rebuilding and draws again with the tone once the context is back", async () => {
    const { gl, calls } = fakeGl();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string) {
      return this.id === "gl" && kind === "webgl2" ? (gl as never) : null;
    } as never);
    const r = await mountRig();
    const gl2 = r.$("#gl") as HTMLCanvasElement;
    expect(r.root.querySelector('#cNotices [data-key="glLost"]')).toBeNull();
    const luts = count(calls, "texImage2D:lut");
    expect(luts).toBeGreaterThan(0);

    lose(gl2);
    const notice = r.root.querySelector('#cNotices [data-key="glLost"]') as HTMLElement & { text: string };
    expect(notice.text).toBe("Vorschau wird neu aufgebaut");

    gl2.dispatchEvent(new Event("webglcontextrestored"));
    await settle();
    expect(r.root.querySelector('#cNotices [data-key="glLost"]')).toBeNull();
    expect(count(calls, "texImage2D:lut")).toBeGreaterThan(luts);
  });
});
