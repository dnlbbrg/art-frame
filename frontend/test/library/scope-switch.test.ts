// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute, type ParsedRoute } from "../../src/nav";
import { DUR, SHIFT } from "../../src/styles/motion";
import "../../src/views/library/strings";

let clampScopeScroll: (saved: number, headerEnd: number) => number;

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
  ({ clampScopeScroll } = await import("../../src/views/library/scope-scroll"));
});

interface Fake {
  el: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  finish: () => void;
  cancel: ReturnType<typeof vi.fn>;
}
let anims: Fake[] = [];

beforeEach(() => {
  anims = [];
  HTMLElement.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) {
    let finish = (): void => {};
    const finished = new Promise<void>((ok) => (finish = ok));
    const a: Fake = { el: this, frames: frames as Keyframe[], options: options as KeyframeAnimationOptions, finish, cancel: vi.fn() };
    anims.push(a);
    return { finished, cancel: a.cancel, playState: "running" } as unknown as Animation;
  }) as unknown as typeof HTMLElement.prototype.animate;
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

type View = HTMLElement & { route: ParsedRoute; updateComplete: Promise<boolean> };

const settle = async (view: View): Promise<void> => {
  for (let i = 0; i < 10; i += 1) {
    await new Promise((r) => setTimeout(r, 5));
    await view.updateComplete;
  }
};

/** The wide library on the mock data inside a scrolling layer (delayScale 1: every call takes 40 ms). */
async function mount(path: string, delayScale = 0): Promise<{ view: View; scroller: HTMLElement }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale }));
  const scroller = document.createElement("section");
  scroller.style.overflowY = "auto";
  new ContextProvider(scroller, { context: storeContext, initialValue: store });
  new ContextProvider(scroller, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-library") as View;
  view.route = parseRoute(path);
  scroller.append(view);
  document.body.append(scroller);
  await settle(view);
  return { view, scroller };
}

/** The heading of the page on screen (a leaving page is inert). */
const heading = (view: View): string | null => view.shadowRoot!.querySelector(".head:not([inert]) af-page-header")?.getAttribute("heading") ?? null;
const leavingHeading = (view: View): string | null => view.shadowRoot!.querySelector(".head[inert] af-page-header")?.getAttribute("heading") ?? null;
const grids = (view: View): HTMLElement[] => [...view.shadowRoot!.querySelectorAll<HTMLElement>(".main lib-grid")];
const currentGrid = (view: View): HTMLElement => view.shadowRoot!.querySelector<HTMLElement>(".main:not([inert]) lib-grid")!;
const scopeAnims = (view: View): Fake[] => anims.filter((a) => a.el.getRootNode() === view.shadowRoot && a.frames.some((f) => "transform" in f && String(f.transform).startsWith("translateY")));
const outs = (list: Fake[]): Fake[] => list.filter((a) => a.frames.at(-1)?.opacity === 0);
const ins = (list: Fake[]): Fake[] => list.filter((a) => a.frames.at(-1)?.opacity === 1);
const yOf = (f: Keyframe | undefined): string => String(f?.transform ?? "");

/** Switch scope; the cross-fade starts at once (the mock answers at once) and is finished here. */
async function switchTo(view: View, path: string): Promise<{ started: Fake[]; during: { heading: string | null; leaving: string | null; grids: number } }> {
  const before = scopeAnims(view).length;
  view.route = parseRoute(path);
  await settle(view);
  const started = scopeAnims(view).slice(before);
  const during = { heading: heading(view), leaving: leavingHeading(view), grids: grids(view).length };
  for (const a of started) a.finish();
  await settle(view);
  return { started, during };
}

describe("library scope switch", () => {
  it("cross-fades: the old page stays as it was while the new one fades in over it, both at once", async () => {
    const { view } = await mount("/library");
    const was = heading(view);
    const oldGrid = currentGrid(view);
    const { started, during } = await switchTo(view, "/library/album/album-familie");
    // both pages are on screen together: never an empty list region between them
    expect(during).toEqual({ heading: "Familie", leaving: was, grids: 2 });
    // header and list region leave together, drifting up (the album lies below "all" in the rail)
    const out = outs(started);
    expect(out).toHaveLength(2);
    for (const a of out) {
      expect(a.el.hasAttribute("inert")).toBe(true);
      expect(a.el.getAttribute("aria-hidden")).toBe("true");
      expect(a.frames[0]).toMatchObject({ opacity: 1 });
      expect(yOf(a.frames.at(-1))).toMatch(new RegExp(`translateY\\(${-SHIFT.tab}px\\)$`));
      expect(a.options.duration).toBeLessThan(DUR.tab);
      expect(a.options.fill).toBe("forwards");
    }
    // the leaving list region is the very grid that was on screen, not a copy
    expect(out.map((a) => a.el)).toContain(oldGrid.closest(".main"));
    const enter = ins(started);
    expect(enter).toHaveLength(2);
    for (const a of enter) {
      expect(a.el.hasAttribute("inert")).toBe(false);
      expect(a.frames[0]).toMatchObject({ opacity: 0, transform: `translateY(${SHIFT.tab}px)` });
      expect(a.frames.at(-1)).toMatchObject({ opacity: 1, transform: "none" });
      expect(a.options.duration).toBe(DUR.tab);
      expect(a.options.fill).toBe("none");
    }
    // once the old page has faded it leaves the DOM; the new one keeps no inline opacity
    expect(grids(view)).toHaveLength(1);
    expect(leavingHeading(view)).toBeNull();
    expect(heading(view)).toBe("Familie");
    expect(oldGrid.isConnected).toBe(false);
    for (const el of view.shadowRoot!.querySelectorAll<HTMLElement>("[data-page]")) expect(el.style.opacity).toBe("");
  });

  it("a scope that still loads never shows the previous scope's tiles, and the old page waits on screen meanwhile", async () => {
    const { view } = await mount("/library", 1);
    type Item = { kind: string; image?: { albums: string[] } };
    const items = (el: HTMLElement): Item[] => (el as unknown as { items: Item[] }).items;
    for (let i = 0; i < 40 && items(currentGrid(view)).length === 0; i += 1) await settle(view);
    const oldGrid = currentGrid(view);
    const oldItems = items(oldGrid);
    expect(oldItems.length).toBeGreaterThan(8);
    const before = scopeAnims(view).length;
    view.route = parseRoute("/library/album/album-familie");
    await view.updateComplete;
    await view.updateComplete;
    // rendered at once under the old page, invisible until the fade starts; the old page is untouched
    expect(heading(view)).toBe("Familie");
    expect(items(oldGrid)).toBe(oldItems);
    const newMain = currentGrid(view).closest<HTMLElement>(".main")!;
    expect(newMain.style.opacity).toBe("0");
    const seen: Item[][] = [];
    for (let i = 0; i < 30; i += 1) {
      await new Promise((r) => setTimeout(r, 5));
      seen.push(items(currentGrid(view)));
    }
    // store updates were never held back: the album's tiles arrived during the switch
    for (const list of seen) for (const it of list) expect(it.image?.albums).toContain("album-familie");
    expect(seen.at(-1)!.length).toBeGreaterThan(0);
    // and the cross-fade started (data in, or DUR.hold over)
    expect(ins(scopeAnims(view).slice(before))).toHaveLength(2);
    expect(newMain.style.opacity).toBe("");
  });

  it("moving up the rail mirrors the direction", async () => {
    const { view } = await mount("/library/trash");
    const { started } = await switchTo(view, "/library");
    expect(outs(started)).toHaveLength(2);
    for (const a of outs(started)) expect(yOf(a.frames.at(-1))).toMatch(new RegExp(`translateY\\(${SHIFT.tab}px\\)$`));
    for (const a of ins(started)) expect(yOf(a.frames[0])).toBe(`translateY(${-SHIFT.tab}px)`);
  });

  it("remembers the scroll position per scope, starts a new scope at the top and holds the old page in place", async () => {
    const { view, scroller } = await mount("/library");
    // the page header ends 100 px down the scrolled content
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (!this.classList.contains("head")) return real.call(this);
      return { left: 0, width: 800, top: 40 - scroller.scrollTop, height: 60, right: 800, bottom: 100 - scroller.scrollTop, x: 0, y: 40 - scroller.scrollTop, toJSON: () => ({}) } as DOMRect;
    });
    scroller.scrollTop = 300;
    const first = await switchTo(view, "/library/album/album-familie");
    expect(scroller.scrollTop).toBe(0);
    expect(scroller.dataset.restoreTop).toMatch(/^0@\d+$/);
    // the old page scrolled up with the restore: it is shifted back by the same 300 px while it fades
    for (const a of outs(first.started)) expect(yOf(a.frames[0])).toBe("translateY(-300px)");
    scroller.scrollTop = 120;
    await switchTo(view, "/library/imports");
    expect(scroller.scrollTop).toBe(0);
    await switchTo(view, "/library");
    expect(scroller.scrollTop).toBe(300);
    await switchTo(view, "/library/album/album-familie");
    expect(scroller.scrollTop).toBe(120);
    // every restore leaves its own mark, so the lab never mistakes two restores to one value for a jump
    const marks = new Set<string>();
    marks.add(scroller.dataset.restoreTop!);
    await switchTo(view, "/library/imports");
    marks.add(scroller.dataset.restoreTop!);
    expect(marks.size).toBe(2);
    // a position that would cut the header in half snaps to the top
    scroller.scrollTop = 60;
    await switchTo(view, "/library/album/album-familie");
    await switchTo(view, "/library/imports");
    expect(scroller.scrollTop).toBe(0);
  });

  it("the same scope again (a search, a sort) neither fades nor scrolls", async () => {
    const { view, scroller } = await mount("/library");
    scroller.scrollTop = 200;
    const before = scopeAnims(view).length;
    view.route = parseRoute("/library");
    await settle(view);
    expect(scopeAnims(view).length).toBe(before);
    expect(scroller.scrollTop).toBe(200);
    expect(grids(view)).toHaveLength(1);
  });

  it("a switch requested while the old scope still fades lands on the last one, with one leaving page at most", async () => {
    const { view } = await mount("/library");
    view.route = parseRoute("/library/album/album-familie");
    await settle(view);
    const first = scopeAnims(view);
    expect(first).toHaveLength(4);
    view.route = parseRoute("/library/imports");
    await settle(view);
    // the album page that was fading in is now the leaving one; the first old page is gone
    expect(grids(view)).toHaveLength(2);
    expect(leavingHeading(view)).toBe("Familie");
    expect(heading(view)).toBe("Von Rahmen");
    for (const a of scopeAnims(view)) a.finish();
    await settle(view);
    expect(grids(view)).toHaveLength(1);
    expect(heading(view)).toBe("Von Rahmen");
  });
});

describe("library scope switch while the new scope still loads", () => {
  it("a second switch before the fade started keeps the page on screen as the leaving one", async () => {
    const { view } = await mount("/library", 1);
    for (let i = 0; i < 40 && !(currentGrid(view) as unknown as { items: unknown[] }).items.length; i += 1) await settle(view);
    const was = heading(view);
    view.route = parseRoute("/library/album/album-familie");
    await view.updateComplete;
    await view.updateComplete;
    view.route = parseRoute("/library/imports");
    await view.updateComplete;
    await view.updateComplete;
    // the album page was never shown: the old page still waits on screen, the newest scope under it
    expect(leavingHeading(view)).toBe(was);
    expect(heading(view)).toBe("Von Rahmen");
    expect(grids(view)).toHaveLength(2);
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setTimeout(r, 10));
    for (const a of scopeAnims(view)) a.finish();
    await settle(view);
    expect(grids(view)).toHaveLength(1);
    expect(heading(view)).toBe("Von Rahmen");
  });
});

describe("clampScopeScroll", () => {
  it.each([
    [0, 120, 0],
    [60, 120, 0],
    [119, 120, 0],
    [120, 120, 120],
    [480, 120, 480],
    [-20, 120, 0],
    [33.6, 0, 34],
  ])("saved %d with the header ending at %d gives %d", (saved, headerEnd, want) => {
    expect(clampScopeScroll(saved, headerEnd)).toBe(want);
  });
});
