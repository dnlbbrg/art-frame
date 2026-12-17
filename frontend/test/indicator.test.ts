// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import { IndicatorController, indicatorTransform } from "../src/components/indicator";
import "../src/components/af-segmented-nav";

const items = ["wall", "frames", "activity"].map((id) => ({ id, label: id, href: `/${id}`, icon: id }));

afterEach(() => vi.restoreAllMocks());

describe("sliding indicator", () => {
  it("measures against the container, also when the container is scrolled", () => {
    expect(indicatorTransform({ left: 100 }, { left: 160, width: 40 })).toBe("translateX(60px) scaleX(40)");
    expect(indicatorTransform({ left: 100 - 30 }, { left: 160, width: 40 })).toBe("translateX(90px) scaleX(40)");
    expect(indicatorTransform({ left: 0 }, { left: 100, width: 40 }, "center", 24)).toBe("translateX(108px)");
  });

  it("finds the current tab once layout arrives, never parking under the first tab (LIVE7)", async () => {
    let laidOut = false;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const id = this.closest?.("a")?.getAttribute("href")?.slice(1) ?? "";
      const left = laidOut ? ({ wall: 10, frames: 110, activity: 210 }[id] ?? 0) : 0;
      const width = laidOut ? 60 : 0;
      return { left, width, top: 0, height: 20, right: left + width, bottom: 20, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const observers: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          observers.push(cb);
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.items = items;
    nav.current = "activity";
    document.body.append(nav);
    await nav.updateComplete;
    const rule = nav.shadowRoot!.querySelector<HTMLElement>(".rule")!;
    // before layout nothing is placed and nothing is shown
    expect(rule.style.transform).toBe("");
    laidOut = true;
    for (const cb of observers) cb();
    expect(rule.style.transform).toContain("translateX(210px)");
    expect(rule.style.opacity).toBe("1");
    nav.remove();
    vi.unstubAllGlobals();
  });

  describe.each([
    ["at once", false],
    ["in the next frame", true],
  ])("after a host update it measures %s", (_name, inFrame) => {
    it("and coalesces the updates of one task into one measurement in frame mode", () => {
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
      const host = Object.assign(document.createElement("div"), { addController() {}, removeController() {}, requestUpdate() {}, updateComplete: Promise.resolve(true) });
      document.body.append(host);
      const ctrl = new IndicatorController(host as never, { container: () => null, indicator: () => null, current: () => null, inFrame });
      const sync = vi.spyOn(ctrl, "sync");
      ctrl.hostUpdated();
      ctrl.hostUpdated();
      if (!inFrame) {
        expect(sync).toHaveBeenCalledTimes(2);
        expect(frames).toHaveLength(0);
      } else {
        expect(sync, "nothing read in the click task").not.toHaveBeenCalled();
        expect(frames, "one frame for both updates").toHaveLength(1);
        frames[0]!(0);
        expect(sync).toHaveBeenCalledTimes(1);
        expect(sync).toHaveBeenCalledWith(true);
        // a host removed before its frame measures nothing
        ctrl.hostUpdated();
        host.remove();
        frames[1]!(0);
        expect(sync).toHaveBeenCalledTimes(1);
      }
      host.remove();
      vi.unstubAllGlobals();
    });
  });

  it("the page navigation measures in the frame", async () => {
    const src = (await import("node:fs")).readFileSync;
    for (const file of ["af-bottom-nav", "af-segmented-nav"]) expect(src(`src/components/${file}.ts`, "utf8")).toMatch(/new IndicatorController\([\s\S]*?inFrame:\s*true/);
  });

  it("slides when the choice changes and snaps when the same element only moves (layout change)", () => {
    const rect = (left: number): DOMRect => ({ left, width: 60, top: 0, height: 20, right: left + 60, bottom: 20, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
    const box = document.createElement("div");
    const rule = document.createElement("i");
    const a = document.createElement("b");
    const b = document.createElement("b");
    const lefts = new Map<Element, number>([
      [a, 10],
      [b, 110],
    ]);
    for (const el of [a, b]) el.getBoundingClientRect = () => rect(lefts.get(el)!);
    box.getBoundingClientRect = () => rect(0);
    rule.animate = vi.fn(() => ({ cancel() {}, playState: "running", finished: Promise.resolve() }) as unknown as Animation);
    let cur = a;
    const host = Object.assign(document.createElement("div"), { addController() {}, removeController() {}, requestUpdate() {}, updateComplete: Promise.resolve(true) });
    const ctrl = new IndicatorController(host as never, { container: () => box, indicator: () => rule, current: () => cur });
    ctrl.sync(false);
    const calls = rule.animate as ReturnType<typeof vi.fn>;
    expect(calls).not.toHaveBeenCalled();
    // the same tab moves (a font or a resize reflowed the row): no slide
    lefts.set(a, 40);
    ctrl.sync(true);
    expect(rule.style.transform).toContain("translateX(40px)");
    expect(calls).not.toHaveBeenCalled();
    // the choice changes: the rule slides
    cur = b;
    ctrl.sync(true);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it("takes its colour from the host's level token, and keeps the host's own colour without one", () => {
    const make = (level: string): HTMLElement => {
      const box = document.createElement("div");
      const rule = document.createElement("i");
      const cur = document.createElement("b");
      box.getBoundingClientRect = () => ({ left: 0, width: 200 }) as DOMRect;
      cur.getBoundingClientRect = () => ({ left: 10, width: 60 }) as DOMRect;
      const host = Object.assign(document.createElement("div"), { addController() {}, removeController() {}, requestUpdate() {}, updateComplete: Promise.resolve(true) });
      if (level) host.style.setProperty("--af-mark-level", level);
      document.body.append(host);
      new IndicatorController(host as never, { container: () => box, indicator: () => rule, current: () => cur }).sync(false);
      host.remove();
      return rule;
    };
    expect(make("rgb(1, 2, 3)").style.background).toBe("var(--af-mark-level)");
    expect(make("").style.background).toBe("");
  });
});
