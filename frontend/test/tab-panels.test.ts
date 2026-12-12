// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../src/components/af-tab-panels";
import type { AfTabPanels } from "../src/components/af-tab-panels";
import { SWIPE_PX } from "../src/components/af-tab-panels";
import { DUR, SHIFT } from "../src/styles/motion";

const ORDER = ["next", "timeline", "all"];

interface Call {
  tab: string;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
}

const rect = (top: number, height: number) => () => ({ top, bottom: top + height, height, left: 0, right: 390, width: 390, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

async function mount(opts: { reduced?: boolean } = {}) {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: !!opts.reduced && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }));
  const scroller = document.createElement("div");
  scroller.style.overflowY = "auto";
  scroller.getBoundingClientRect = rect(0, 800);
  const el = document.createElement("af-tab-panels") as AfTabPanels;
  el.order = ORDER;
  el.value = "next";
  const calls: Call[] = [];
  el.innerHTML = `<div slot="tablist">tabs</div>${ORDER.map((id) => `<div data-tab="${id}">${id}</div>`).join("")}`;
  for (const p of el.querySelectorAll<HTMLElement>("[data-tab]")) {
    p.getBoundingClientRect = rect(0, 300);
    p.animate = vi.fn((frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) => {
      calls.push({ tab: p.dataset.tab!, frames: frames as Keyframe[], options: options as KeyframeAnimationOptions });
      return { finished: new Promise(() => {}), playState: "running", cancel() {} } as unknown as Animation;
    }) as unknown as typeof p.animate;
  }
  scroller.append(el);
  document.body.append(scroller);
  await el.updateComplete;
  // The tablist's own place: the stage starts 200 px into the content, under a 48 px bar.
  const stage = el.shadowRoot!.querySelector<HTMLElement>(".stage")!;
  const bar = el.shadowRoot!.querySelector<HTMLElement>(".bar")!;
  bar.getBoundingClientRect = rect(0, 48);
  stage.getBoundingClientRect = () => rect(248 - scroller.scrollTop, 300)();
  const panel = (id: string): HTMLElement => el.querySelector<HTMLElement>(`[data-tab="${id}"]`)!;
  const go = async (id: string): Promise<void> => {
    el.value = id;
    await el.updateComplete;
  };
  return { el, scroller, calls, panel, go, stage };
}

const shown = (el: AfTabPanels): string[] => [...el.querySelectorAll<HTMLElement>("[data-tab]")].filter((p) => !p.hidden).map((p) => p.dataset.tab!);

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("af-tab-panels", () => {
  it("shows one panel per tab and keeps the others alive, hidden and inert", async () => {
    const { el, panel, go } = await mount();
    expect(shown(el)).toEqual(["next"]);
    const kept = panel("all");
    for (const id of ["timeline", "all", "next"]) {
      await go(id);
      (el as unknown as { finish(): void }).finish();
      expect(shown(el), id).toEqual([id]);
      for (const other of ORDER.filter((o) => o !== id)) expect(panel(other).inert, `${other} while ${id}`).toBe(true);
      expect(panel(id).inert).toBe(false);
    }
    expect(panel("all")).toBe(kept);
    expect(el.shadowRoot!.querySelector(".bar slot[name='tablist']")).not.toBeNull();
  });

  it("overlaps the two panels with a fade in tab direction and holds the height meanwhile", async () => {
    const { el, calls, panel, go, stage } = await mount();
    await go("timeline");
    const out = calls.find((c) => c.tab === "next")!;
    const into = calls.find((c) => c.tab === "timeline")!;
    expect(out.frames.at(-1)).toEqual({ opacity: 0, transform: `translateX(${-SHIFT.tab}px)` });
    expect(into.frames[0]).toEqual({ opacity: 0, transform: `translateX(${SHIFT.tab}px)` });
    expect(into.options.duration).toBe(DUR.tab);
    expect(out.options.duration!).toBeLessThan(DUR.tab);
    // Both are on screen at once, the old one taken out of the flow.
    expect(shown(el)).toEqual(["next", "timeline"]);
    expect(panel("next").style.position).toBe("absolute");
    expect(panel("next").inert).toBe(true);
    expect(stage.style.minHeight).toBe("300px");
    (el as unknown as { finish(): void }).finish();
    expect(stage.style.minHeight).toBe("");
    expect(panel("next").style.position).toBe("");
    // Backwards the motion turns round.
    calls.length = 0;
    await go("next");
    expect(calls.find((c) => c.tab === "timeline")!.frames.at(-1)).toEqual({ opacity: 0, transform: `translateX(${SHIFT.tab}px)` });
    expect(calls.find((c) => c.tab === "next")!.frames[0]).toEqual({ opacity: 0, transform: `translateX(${-SHIFT.tab}px)` });
  });

  it("fades only under reduced motion, never longer than the reduced duration", async () => {
    const { calls, go } = await mount({ reduced: true });
    await go("all");
    expect(calls).toHaveLength(2);
    for (const c of calls) {
      for (const f of c.frames) expect(f.transform, c.tab).toBeUndefined();
      expect(c.options.duration!).toBeLessThanOrEqual(DUR.reduced);
    }
  });

  it("leaves the page alone while the tablist sits in its place", async () => {
    const { scroller, go } = await mount();
    scroller.scrollTop = 120;
    await go("timeline");
    expect(scroller.scrollTop).toBe(120);
  });

  it("while the tablist is stuck, brings each tab back to its own scroll position, at least the panel top", async () => {
    const { el, scroller, go } = await mount();
    const finish = (): void => (el as unknown as { finish(): void }).finish();
    scroller.scrollTop = 900;
    await go("timeline");
    finish();
    // Never seen: the panel starts right under the stuck tablist.
    expect(scroller.scrollTop).toBe(200);
    scroller.scrollTop = 640;
    await go("next");
    finish();
    expect(scroller.scrollTop).toBe(900);
    await go("timeline");
    finish();
    expect(scroller.scrollTop).toBe(640);
    // A place remembered from before the tablist stuck is raised to the panel top, so the tablist stays stuck.
    scroller.scrollTop = 120;
    await go("all");
    finish();
    expect(scroller.scrollTop).toBe(120);
    scroller.scrollTop = 500;
    await go("timeline");
    finish();
    expect(scroller.scrollTop).toBe(200);
  });

  it("moves to the neighbour tab on a sideways swipe both ways, not past the ends and not on a scroll", async () => {
    const { el, go } = await mount();
    const got: string[] = [];
    el.addEventListener("af-change", (e) => got.push((e as CustomEvent<string>).detail));
    const stage = el.shadowRoot!.querySelector<HTMLElement>(".stage")!;
    const swipe = (dx: number, dy = 0, pointerType = "touch", from: EventTarget = stage): void => {
      from.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType, clientX: 200, clientY: 300, bubbles: true, composed: true }));
      from.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, pointerType, clientX: 200 + dx, clientY: 300 + dy, bubbles: true, composed: true }));
    };
    swipe(-SWIPE_PX - 4);
    expect(got).toEqual(["timeline"]);
    swipe(SWIPE_PX + 4);
    expect(got, "first tab has no left neighbour").toEqual(["timeline"]);
    await go("timeline");
    swipe(SWIPE_PX + 4);
    expect(got).toEqual(["timeline", "next"]);
    await go("all");
    swipe(-SWIPE_PX - 4);
    expect(got, "last tab has no right neighbour").toEqual(["timeline", "next"]);
    swipe(SWIPE_PX - 10);
    swipe(SWIPE_PX + 4, 60);
    swipe(SWIPE_PX + 4, 0, "mouse");
    expect(got, "short, steep and mouse moves are no swipes").toEqual(["timeline", "next"]);
    // A swipe that starts in something scrolling sideways belongs to it.
    const wide = document.createElement("div");
    wide.style.overflowX = "auto";
    Object.defineProperty(wide, "scrollWidth", { value: 900 });
    Object.defineProperty(wide, "clientWidth", { value: 300 });
    el.querySelector<HTMLElement>("[data-tab='all']")!.append(wide);
    swipe(SWIPE_PX + 4, 0, "touch", wide);
    expect(got).toEqual(["timeline", "next"]);
    swipe(SWIPE_PX + 4, 0, "touch", el.querySelector<HTMLElement>("[data-tab='all']")!);
    expect(got).toEqual(["timeline", "next", "timeline"]);
    // The tablist keeps its own gestures.
    swipe(SWIPE_PX + 4, 0, "touch", el.querySelector<HTMLElement>("[slot='tablist']")!);
    expect(got).toEqual(["timeline", "next", "timeline"]);
  });
  it("passes the border-box reset on to its panels, so percent wide content with padding stays inside its track", async () => {
    // Slotted panels inherit box-sizing through the slot in this shadow tree. Without the reset here the narrow
    // timeline's blocks fell back to content-box and ran 16 px past the end of their track.
    const css = ((customElements.get("af-tab-panels") as unknown as typeof LitElement).elementStyles ?? [])
      .map((x) => (x as { cssText: string }).cssText)
      .join("\n");
    expect(css).toMatch(/:host \{[^}]*box-sizing: border-box/);
    expect(css).toMatch(/\*,\s*\*::before,\s*\*::after \{[^}]*box-sizing: inherit/);
  });
});
