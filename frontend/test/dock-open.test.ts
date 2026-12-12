// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it, vi } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { AUTO_EXPAND_MS, AfDock as AfDockClass, type AfDock } from "../src/components/af-dock";
import { overallProgress } from "../src/data/delivery";
import { delivery, mount } from "./dock-support";

describe("dock: opened by the user stays open until the user closes it", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
  const expandedOf = (dock: AfDock) => dock.shadowRoot!.querySelector(".summary")!.getAttribute("aria-expanded");

  /** The panel sits inside two open shadow roots, like inside Home Assistant. */
  async function mountNested(deliveries: DeliveryEntry[]): Promise<{ dock: AfDock; store: Store; button: HTMLElement }> {
    setLanguage("de");
    const store = new Store();
    const outer = document.createElement("div");
    const middle = document.createElement("div");
    outer.attachShadow({ mode: "open" }).append(middle);
    new ContextProvider(outer, { context: storeContext, initialValue: store });
    new ContextProvider(outer, { context: sizeContext, initialValue: "wide" });
    document.body.append(outer);
    const dock = document.createElement("af-dock") as AfDock;
    middle.attachShadow({ mode: "open" }).append(dock);
    for (const d of deliveries) store.applyDelivery(d);
    await dock.updateComplete;
    (store as unknown as { set(patch: object): void }).set({ status: "ready" });
    await dock.updateComplete;
    return { dock, store, button: dock.shadowRoot!.querySelector(".summary") as HTMLElement };
  }
  /** A real click: pointer enters, presses, focus lands, releases, click. */
  function press(button: HTMLElement): void {
    const o = { bubbles: true, composed: true };
    button.dispatchEvent(new PointerEvent("pointerenter", o));
    button.dispatchEvent(new PointerEvent("pointerdown", o));
    button.dispatchEvent(new FocusEvent("focusin", o));
    button.dispatchEvent(new PointerEvent("pointerup", o));
    button.dispatchEvent(new MouseEvent("click", o));
  }

  /** Stand-in for the browser's animations: a finished animation keeps its last frame until it is cancelled. */
  function fakeAnimations(): { held: (el: Element) => number; finish: () => void; restore: () => void } {
    const pending: (() => void)[] = [];
    const all = new WeakMap<Element, { cancelled: boolean; endsHidden: boolean }[]>();
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const before = { animate: proto.animate, getAnimations: proto.getAnimations };
    proto.animate = function (this: Element, frames: Keyframe[]) {
      const entry = {
        cancelled: false,
        endsHidden: frames[frames.length - 1]?.opacity === 0,
        cancel() {
          entry.cancelled = true;
        },
      };
      all.set(this, [...(all.get(this) ?? []), entry]);
      return { finished: new Promise<void>((r) => pending.push(r)), cancel: entry.cancel };
    };
    proto.getAnimations = function (this: Element) {
      return (all.get(this) ?? []).filter((a) => !a.cancelled);
    };
    return {
      finish: () => pending.splice(0).forEach((r) => r()),
      held: (el) => (all.get(el) ?? []).filter((a) => !a.cancelled && a.endsHidden).length,
      restore: () => Object.assign(proto, before),
    };
  }

  it("a click on the collapsed bar opens it and a store update every second does not close it", async () => {
    const { dock, store, button } = await mountNested([delivery("a", "uploading", { created_at: at(270) })]);
    press(button);
    await dock.updateComplete;
    expect(expandedOf(dock)).toBe("true");
    for (let i = 0; i < 3; i++) {
      store.applyDelivery(delivery("a", "uploading", { created_at: at(270), updated_at: new Date().toISOString() }));
      await new Promise((r) => setTimeout(r, 1100));
      await dock.updateComplete;
    }
    store.applyDelivery(delivery("fresh", "queued", { source: "panel", created_at: at(0) }));
    await dock.updateComplete;
    await dock.updateComplete;
    expect(expandedOf(dock)).toBe("true");
    expect(dock.shadowRoot!.querySelectorAll(".pop af-ticket")).toHaveLength(2);
  }, 10_000);

  it("a popover reopened while it is still fading out is not held at opacity 0 by the exit animation", async () => {
    const fake = fakeAnimations();
    try {
      const { dock, button } = await mountNested([delivery("a", "uploading", { created_at: at(270) })]);
      const pop = dock.shadowRoot!.querySelector(".pop") as HTMLElement;
      press(button);
      await dock.updateComplete;
      press(button);
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("false");
      press(button);
      await dock.updateComplete;
      fake.finish();
      await new Promise((r) => setTimeout(r, 0));
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
      expect(fake.held(pop), "no earlier exit animation keeps the popover at opacity 0").toBe(0);
    } finally {
      fake.restore();
    }
  });

  it("a popover opened again after a finished close is not held at opacity 0 either", async () => {
    const fake = fakeAnimations();
    try {
      const { dock, button } = await mountNested([delivery("a", "uploading", { created_at: at(270) })]);
      const pop = dock.shadowRoot!.querySelector(".pop") as HTMLElement;
      press(button);
      await dock.updateComplete;
      press(button);
      await dock.updateComplete;
      fake.finish();
      await new Promise((r) => setTimeout(r, 0));
      await dock.updateComplete;
      press(button);
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
      expect(fake.held(pop)).toBe(0);
    } finally {
      fake.restore();
    }
  });

  it("a popover the dock opened itself stays once the user presses inside it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const { dock, store } = await mountNested([]);
      store.applyDelivery(delivery("mine", "queued", { source: "panel", created_at: at(0) }));
      await dock.updateComplete;
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
      dock.shadowRoot!.querySelector(".summary")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true }));
      vi.advanceTimersByTime(AUTO_EXPAND_MS + 500);
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("dock: keyboard, empty list and medium width", () => {
  const expandedOf = (dock: AfDock) => dock.shadowRoot!.querySelector(".summary")?.getAttribute("aria-expanded");

  it("a popover the dock opened itself stays once focus Tabs into it", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const { dock, store } = await mount([]);
      store.applyDelivery(delivery("mine", "queued", { source: "panel", created_at: new Date().toISOString() }));
      await dock.updateComplete;
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
      dock.shadowRoot!.querySelector(".summary")!.dispatchEvent(new FocusEvent("focusin", { bubbles: true, composed: true }));
      dock.dispatchEvent(new FocusEvent("focusout", { bubbles: true, composed: true, relatedTarget: document.body }));
      vi.advanceTimersByTime(AUTO_EXPAND_MS + 500);
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
    } finally {
      vi.useRealTimers();
    }
  });

  it("the popover closes with the last delivery, also one the user opened", async () => {
    const { dock, store } = await mount([delivery("a", "uploading")]);
    (dock.shadowRoot!.querySelector(".summary") as HTMLElement).click();
    await dock.updateComplete;
    expect(expandedOf(dock)).toBe("true");
    store.applyDelivery(delivery("a", "shown"));
    (store as unknown as { set(patch: object): void }).set({ deliveries: [] });
    await dock.updateComplete;
    expect(dock.shadowRoot!.querySelector(".summary")).toBeNull();
    expect(dock.shadowRoot!.querySelector(".pop")).toBeNull();
  });

  it("medium width shows the same collapsed bar with its line as wide", async () => {
    const { dock } = await mount([delivery("a", "uploading", { timings: { progress: 0.5 } })], "medium");
    const root = dock.shadowRoot!;
    expect(dock.hasAttribute("narrow")).toBe(false);
    expect(root.querySelector(".summary")).not.toBeNull();
    expect(root.querySelector(".bar")).toBeNull();
    expect(root.querySelectorAll(".line")).toHaveLength(1);
  });

  it("the line fills to the phase it sits next to", async () => {
    for (const [phase, p] of [
      ["queued", 0],
      ["preparing", 0.25],
      ["shown", 1],
    ] as const) {
      const { dock } = await mount([delivery(phase, phase)]);
      expect(Number((dock.shadowRoot!.querySelector(".line") as HTMLElement).style.getPropertyValue("--p"))).toBe(p);
      dock.parentElement!.remove();
    }
  });
});

describe("dock progress line", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
  const lineOf = async (d: DeliveryEntry, size: PanelSize = "wide") => {
    const { dock } = await mount([d], size);
    const line = dock.shadowRoot!.querySelector(".line") as HTMLElement;
    dock.parentElement!.remove();
    return { cls: line.className.trim(), p: Number(line.style.getPropertyValue("--p")) };
  };

  it("grows over the phases and reaches the end only when shown", () => {
    const now = Date.now();
    const p = (phase: DeliveryEntry["phase"], extra: Partial<DeliveryEntry> = {}) => overallProgress(delivery("x", phase, extra), null, now);
    expect(p("queued")).toBe(0);
    expect(p("preparing")).toBe(0.25);
    expect(p("uploading", { updated_at: new Date(now).toISOString(), timings: { progress: 0.5 } })).toBeCloseTo(0.375);
    const confirming = p("confirming", { updated_at: new Date(now - 3_600_000).toISOString() });
    expect(confirming).toBeGreaterThan(0.6);
    expect(confirming, "creeps, never to the end").toBeLessThan(0.75);
    expect(p("shown")).toBe(1);
  });

  it("creeps while confirming and only steps under reduced motion", () => {
    const base = Date.now();
    const d = delivery("c", "confirming", { updated_at: new Date(base).toISOString() });
    expect(overallProgress(d, null, base + 20_000)).toBeGreaterThan(overallProgress(d, null, base + 5_000));
    expect(overallProgress(d, null, base + 20_000, true)).toBe(overallProgress(d, null, base + 5_000, true));
  });

  for (const size of ["wide", "narrow"] as PanelSize[]) {
    it(`${size}: the collapsed bar draws the lead delivery's line in its state colour`, async () => {
      const run = await lineOf(delivery("a", "uploading", { created_at: at(5), updated_at: at(1), timings: { progress: 0.5 } }), size);
      expect(run.cls).toBe("line");
      expect(run.p).toBeCloseTo(0.375, 2);
      const late = await lineOf(delivery("b", "uploading", { created_at: at(3600), updated_at: at(3500) }), size);
      expect(late.cls).toContain("stuck");
      const bad = await lineOf(delivery("c", "failed"), size);
      expect(bad.cls).toContain("alert");
      const done = await lineOf(delivery("d", "shown"), size);
      expect(done.cls).toContain("done");
      expect(done.p).toBe(1);
    });
  }

  it("shows the lead delivery's line with several deliveries, the count stays", async () => {
    const { dock } = await mount([delivery("slow", "uploading", { created_at: at(3600) }), delivery("new", "queued", { created_at: at(2) })]);
    const root = dock.shadowRoot!;
    expect(root.querySelector(".line")?.classList.contains("stuck")).toBe(true);
    expect(root.querySelector(".more")?.textContent).toBe("+1");
    expect(root.querySelectorAll(".line")).toHaveLength(1);
  });

  it("under reduced motion the line steps with the phase instead of creeping", async () => {
    const mq = vi
      .spyOn(window, "matchMedia")
      .mockImplementation((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    try {
      const a = await lineOf(delivery("a", "confirming", { updated_at: at(5) }));
      const b = await lineOf(delivery("b", "confirming", { updated_at: at(25) }));
      expect(a.p).toBe(0.625);
      expect(b.p).toBe(0.625);
    } finally {
      mq.mockRestore();
    }
    const c = await lineOf(delivery("c", "confirming", { updated_at: at(25) }));
    expect(c.p).toBeGreaterThan(0.625);
  });

  it("styles the line with tokens and no creeping transition under reduced motion", async () => {
    const css = [AfDockClass.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("\n");
    expect(css).toMatch(/\.line\.stuck::before \{[^}]*var\(--af-warning-edge\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^@]*\.line::before \{\s*transition: none/);
    expect(css).not.toMatch(/background-color var\(--af-dur-color\)[^;]*;\s*\}\s*\.line\./);
    expect(css).toMatch(/\.line::before \{[^}]*transition: transform var\(--af-dur-slow\) var\(--af-ease-linear\);/);
  });

  it("a popover the dock opened itself stays after the pointer only passed over it", async () => {
    const expandedOf = (d: AfDock) => d.shadowRoot!.querySelector(".summary")?.getAttribute("aria-expanded");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const { dock, store } = await mount([]);
      store.applyDelivery(delivery("mine", "queued", { source: "panel", created_at: new Date().toISOString() }));
      await dock.updateComplete;
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
      dock.dispatchEvent(new PointerEvent("pointerenter"));
      vi.advanceTimersByTime(AUTO_EXPAND_MS + 500);
      dock.dispatchEvent(new PointerEvent("pointerleave"));
      await dock.updateComplete;
      expect(expandedOf(dock)).toBe("true");
    } finally {
      vi.useRealTimers();
    }
  });
});
