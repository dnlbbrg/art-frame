// @vitest-environment happy-dom
/**
 * Readouts and motion of the Settings charts: the figures each readout names on fixture data and at the edges, the keyboard
 * and touch paths, the reduced-motion path, and that the grow-in plays once and never again on an unrelated render.
 */
import { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { formatNumber, setLanguage } from "../src/i18n";
import { FirstSightController } from "../src/styles/motion";
import "../src/components/af-rolling-number";
import "../src/views/schedules/budget-meter";
import "../src/views/schedules/usage-charts";
import { settle, q, day, usage, curve, key } from "./support/settings-charts";

beforeAll(() => {
  setLanguage("de", "24");
});

afterEach(() => {
  document.body.innerHTML = "";
});

/* ------------------------------------------------------------------ test doubles */

/** An IntersectionObserver the test lets fire. */
class FakeSight {
  static all: FakeSight[] = [];
  observed: Element[] = [];
  connected = true;
  constructor(private readonly cb: IntersectionObserverCallback) {
    FakeSight.all.push(this);
  }
  observe(el: Element): void {
    this.observed.push(el);
  }
  disconnect(): void {
    this.connected = false;
  }
  unobserve(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  /** Every live observer watching an element in `root` sees it. */
  static show(): void {
    for (const o of FakeSight.all.filter((x) => x.connected)) {
      o.cb(
        o.observed.map((target) => ({ isIntersecting: true, target }) as unknown as IntersectionObserverEntry),
        o as unknown as IntersectionObserver,
      );
    }
  }
}

function useSight(): void {
  const original = globalThis.IntersectionObserver;
  FakeSight.all = [];
  globalThis.IntersectionObserver = FakeSight as unknown as typeof IntersectionObserver;
  onTestFinished(() => {
    globalThis.IntersectionObserver = original;
  });
}

function useReducedMotion(reduce: boolean): void {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({ matches: reduce && query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  onTestFinished(() => {
    window.matchMedia = original;
  });
}

/** Spy on Element.animate; restored after the test (a stub without cancel() breaks later tests). */
function spyAnimate(): ReturnType<typeof vi.fn> {
  const spy = vi.fn(() => ({ finished: Promise.resolve(), cancel() {} }));
  const proto = Element.prototype as unknown as { animate: unknown };
  const original = proto.animate;
  proto.animate = spy;
  onTestFinished(() => {
    proto.animate = original;
  });
  return spy;
}

/* ------------------------------------------------------------------ motion */

describe("chart motion", () => {
  it("the day curve waits at the baseline until seen, grows in once, staggered, and never again on an unrelated render", async () => {
    useSight();
    useReducedMotion(false);
    const animate = spyAnimate();
    const el = await curve(day({ 7: 40, 9: 70, 10: 30 }), 10);
    expect(q(el, ".cols.wait"), "waits until it shows").not.toBeNull();
    expect(animate).not.toHaveBeenCalled();
    FakeSight.show();
    await settle(el);
    expect(q(el, ".cols.wait")).toBeNull();
    const grows = animate.mock.calls as unknown as [Keyframe[], KeyframeAnimationOptions][];
    expect(grows).toHaveLength(11);
    expect(grows[0]![0][0]!.transform).toBe("scaleY(0)");
    expect(grows.map(([, o]) => o.delay)).toEqual(Array.from({ length: 11 }, (_, i) => i * 12));
    for (const [, o] of grows) expect(o.fill, "the grow ends at the resting state").toBe("backwards");
    animate.mockClear();
    // unrelated renders: the readout moves, the kind and the share change, the same numbers arrive again
    key(q(el, ".plot")!, "ArrowLeft");
    el.kind = "confirm";
    el.share = 6000;
    el.minute = 40;
    await settle(el);
    el.hourly = [...el.hourly];
    await settle(el);
    FakeSight.show();
    await settle(el);
    expect(animate, "no grow and no move on an unrelated render").not.toHaveBeenCalled();
    // new data: only the hour that changed moves, from its old height (a transform, never the height)
    el.hourly = day({ 7: 40, 9: 70, 10: 50 });
    await settle(el);
    const moves = animate.mock.calls as unknown as [Keyframe[], KeyframeAnimationOptions][];
    expect(moves).toHaveLength(1);
    expect(moves[0]![0][0]!.transform).toBe(`scaleY(${30 / 50})`);
    expect(moves[0]![0][1]!.transform).toBe("none");
  });

  it("under reduced motion the curve and the week show their final state at once and play nothing", async () => {
    useSight();
    useReducedMotion(true);
    const animate = spyAnimate();
    const el = await curve(day({ 9: 70, 10: 30 }), 10);
    expect(q(el, ".cols.wait")).toBeNull();
    expect(FakeSight.all, "nothing waits to be seen").toHaveLength(0);
    el.hourly = day({ 9: 70, 10: 60 });
    await settle(el);
    expect(q<HTMLElement>(el, ".col.now i")!.style.height).toBe("60%");
    const strip = document.createElement("af-week-strip") as LitElement & { history: unknown[] };
    strip.history = usage.history!;
    document.body.append(strip);
    await settle(strip);
    expect(q(strip, ".days.wait")).toBeNull();
    // the CSS keeps the reduced case too: no transition, the waiting state drawn at its end
    const css = ((customElements.get("af-day-curve") as unknown as typeof LitElement).elementStyles ?? []).map((x) => (x as { cssText: string }).cssText).join("\n");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.wait \.col i \{\s*transform: none;/);
    expect(animate).not.toHaveBeenCalled();
  });

  it("the week strip grows each day from its start, 30 ms apart, once", async () => {
    useSight();
    useReducedMotion(false);
    const animate = spyAnimate();
    const strip = document.createElement("af-week-strip") as LitElement & { history: { day: string; used: number; share: number }[] };
    strip.history = usage.history!;
    document.body.append(strip);
    await settle(strip);
    expect(q(strip, ".days.wait")).not.toBeNull();
    FakeSight.show();
    await settle(strip);
    const grows = animate.mock.calls as unknown as [Keyframe[], KeyframeAnimationOptions][];
    expect(grows).toHaveLength(usage.history!.length);
    expect(grows.map(([, o]) => o.delay)).toEqual(usage.history!.map((_, i) => i * 30));
    expect(grows[0]![0][1]!.transform).toBe(`scaleX(${usage.history![0]!.used / 5000})`);
    animate.mockClear();
    key(q(strip, ".days")!, "ArrowLeft");
    await settle(strip);
    strip.history = [...strip.history];
    await settle(strip);
    expect(animate).not.toHaveBeenCalled();
    expect(q(strip, ".readout")!.textContent, "the keyboard starts at the last day").toMatch(new RegExp(`: ${formatNumber(usage.history!.at(-1)!.used)} von`));
  });

  it("counts the hero figure up once when it first shows, and a new value mid-count ends the count", async () => {
    useSight();
    useReducedMotion(false);
    const frames: FrameRequestCallback[] = [];
    const raf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = ((cb: FrameRequestCallback) => frames.push(cb)) as typeof requestAnimationFrame;
    onTestFinished(() => {
      globalThis.requestAnimationFrame = raf;
    });
    const roll = document.createElement("af-rolling-number") as LitElement & { value: number; countIn: boolean };
    roll.countIn = true;
    roll.value = 1840;
    document.body.append(roll);
    await settle(roll);
    const shown = (): string => q(roll, ".sr-only")!.textContent!;
    expect(shown(), "starts at 0 until seen").toBe("0");
    FakeSight.show();
    const step = async (t: number): Promise<void> => {
      frames.shift()!(t);
      await settle(roll);
    };
    await step(1000);
    await step(1100);
    const mid = Number(shown().replace(/\D/g, ""));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1840);
    await step(1000 + 560);
    expect(shown()).toBe(formatNumber(1840));
    expect(frames, "the count stops at its value").toHaveLength(0);
    // a second count never runs: a new value rolls its digits only
    roll.value = 1900;
    await settle(roll);
    expect(shown()).toBe(formatNumber(1900));
    expect(frames).toHaveLength(0);

    const again = document.createElement("af-rolling-number") as LitElement & { value: number; countIn: boolean };
    again.countIn = true;
    again.value = 500;
    document.body.append(again);
    await settle(again);
    FakeSight.show();
    frames.shift()!(0);
    await settle(again);
    again.value = 620;
    await settle(again);
    expect(q(again, ".sr-only")!.textContent, "a new value mid-count shows at once").toBe("620");
  });

  it("a rolling number without count-in or under reduced motion shows its value at once", async () => {
    useSight();
    useReducedMotion(true);
    const roll = document.createElement("af-rolling-number") as LitElement & { value: number; countIn: boolean };
    roll.countIn = true;
    roll.value = 1840;
    document.body.append(roll);
    await settle(roll);
    expect(q(roll, ".sr-only")!.textContent).toBe(formatNumber(1840));
  });

  it("FirstSightController decides once, on the first render with content", () => {
    useSight();
    useReducedMotion(false);
    let ready = false;
    const host = { addController() {}, requestUpdate: vi.fn(), updateComplete: Promise.resolve(true) };
    const target = document.createElement("div");
    const enter = vi.fn();
    const c = new FirstSightController(
      host as never,
      () => ready,
      () => target,
      enter,
    );
    c.hostUpdate();
    expect(c.waiting, "no content yet: no decision").toBe(false);
    ready = true;
    c.hostUpdate();
    c.hostUpdated();
    expect(c.waiting).toBe(true);
    c.hostUpdated();
    expect(FakeSight.all, "one observer, not one per render").toHaveLength(1);
    FakeSight.show();
    expect(c.entered).toBe(true);
    expect(c.waiting).toBe(false);
  });
});
