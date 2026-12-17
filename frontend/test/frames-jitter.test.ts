// @vitest-environment happy-dom
/**
 * Drawn frames never jump after their first paint: the Rahmen list glides only on a new order, keeps the battery
 * line's place while the forecast is read, and the detail switches frames in place (stage morph, facts held).
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { orientationFor } from "../src/data/delivery";
import { classify, layerKey, parseRoute } from "../src/nav";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfFrameUnit } from "../src/views/frames/frame-unit";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-unit";

async function rig(fixture: "battery" | "default" = "battery"): Promise<{ store: Store; host: HTMLElement }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host };
}

const box = (left: number, top: number, width = 100, height = 60): DOMRect => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("Rahmen list: items glide only when their order changes", () => {
  it("content arriving and the page's entering slide move no item, a new order glides it", async () => {
    const r = await rig();
    const v = document.createElement("af-view-frames") as AfViewFrames;
    Object.assign(v, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    r.host.append(v);
    await v.updateComplete;
    const units = [...v.shadowRoot!.querySelectorAll<HTMLElement>("af-frame-unit")].slice(0, 2);
    const animate = vi.fn().mockReturnValue({ finished: Promise.resolve() });
    for (const u of units) u.animate = animate as unknown as typeof u.animate;
    let page = box(0, 0, 1000, 800);
    v.getBoundingClientRect = () => page;
    const glide = (v as unknown as { glide(): void }).glide.bind(v);
    const at = (a: number, b: number, dx = 0): void => {
      units[0]!.getBoundingClientRect = () => box(dx, a);
      units[1]!.getBoundingClientRect = () => box(dx, b);
    };
    at(100, 200);
    glide();
    // the battery line arrives in the first item: the second one moves down, the order is the same
    at(100, 220);
    glide();
    // the page layer slides in by 12 px: everything moves with it
    page = box(12, 0, 1000, 800);
    at(100, 220, 12);
    glide();
    expect(animate).not.toHaveBeenCalled();
    // a rename reorders the two: both glide from where they stood
    const [a, b] = units.map((u) => u.getAttribute("device-id")!);
    units[0]!.setAttribute("device-id", b!);
    units[1]!.setAttribute("device-id", a!);
    glide();
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it("measures the items in the frame after a render, never while the page is still being built", async () => {
    const r = await rig();
    const v = document.createElement("af-view-frames") as AfViewFrames;
    Object.assign(v, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    const read = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    r.host.append(v);
    await v.updateComplete;
    const readUnits = (): number => read.mock.contexts.filter((el) => (el as HTMLElement).localName === "af-frame-unit").length;
    expect(readUnits()).toBe(0);
    await new Promise((ok) => requestAnimationFrame(() => ok(undefined)));
    expect(readUnits()).toBeGreaterThan(0);
  });

  it("a frame item keeps the runtime line's place while the forecast is read", async () => {
    const r = await rig();
    const unit = document.createElement("af-frame-unit") as AfFrameUnit;
    unit.deviceId = "AA0000000001";
    unit.runtime = undefined;
    r.host.append(unit);
    await unit.updateComplete;
    const pending = unit.shadowRoot!.querySelector(".line.runtime.pending");
    expect(pending).toBeTruthy();
    expect(pending!.getAttribute("aria-hidden")).toBe("true");
    // no forecast at all: no line and no kept place
    unit.runtime = null;
    await unit.updateComplete;
    expect(unit.shadowRoot!.querySelector(".line.runtime")).toBeNull();
  });
});

describe("frame detail: the switcher changes the frame in place", () => {
  it("every frame shares the detail's layer, so a switch is no page change", () => {
    const a = parseRoute("/frames/AA0000000001");
    const b = parseRoute("/frames/AA0000000002");
    expect(layerKey(a)).toBe(layerKey(b));
    expect(layerKey(a)).not.toBe(layerKey(parseRoute("/frames")));
    expect(classify({ from: a, to: b, fromSeq: 1, toSeq: 2 })).toBe("none");
  });

  it("keeps its sections, morphs the stage from the old frame's box and holds the facts until the forecast is in", async () => {
    const r = await rig("default");
    // a portrait frame switches to a landscape one
    const portrait = r.store.state.frames.find((f) => orientationFor(f.info.mounting) === "portrait")!;
    const landscape = r.store.state.frames.find((f) => orientationFor(f.info.mounting) === "landscape")!;
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = portrait.info.device_id;
    r.host.append(el);
    // the sections below the fold follow the first frame
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector(".data-disclosure")).toBeTruthy());
    const frame = el.shadowRoot!.querySelector(".stage af-frame") as HTMLElement;
    const animate = vi.fn().mockReturnValue({ finished: Promise.resolve(), cancel() {} });
    frame.animate = animate as unknown as typeof frame.animate;
    // the box follows what the stage draws
    const orientation = (): string | null => frame.getAttribute("orientation");
    expect(orientation()).toBe("portrait");
    frame.getBoundingClientRect = () => (orientation() === "portrait" ? box(100, 100, 200, 260) : box(60, 140, 300, 220));
    el.deviceId = landscape.info.device_id;
    await el.updateComplete;
    expect(orientation()).toBe("landscape");
    // the sections never leave for a frame (they did: the whole column popped back in)
    expect(el.shadowRoot!.querySelector(".data-disclosure")).toBeTruthy();
    expect(el.shadowRoot!.querySelector(".detail.holding")).toBeTruthy();
    await vi.waitFor(() => expect(animate).toHaveBeenCalled());
    const first = (animate.mock.calls[0]![0] as Keyframe[])[0]!;
    expect(String(first.transform)).toMatch(/^translate\(40px, -40px\) scale\(0\.66+\d*, 1\.18\d*\)$/);
    // a switch is no turn of the same frame: no quarter turn plays
    expect(animate.mock.calls.some(([k]) => JSON.stringify(k).includes("rotate"))).toBe(false);
    // the facts wait for the new frame's forecast (when it has a battery), then show
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector(".detail.holding")).toBeNull());
  });
});
