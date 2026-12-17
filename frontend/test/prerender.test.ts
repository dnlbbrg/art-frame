// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LitElement, html } from "lit";
import type { AfRouterOutlet } from "../src/components/af-router-outlet";
import "../src/components/af-router-outlet";
import { localReady } from "../src/app-shell";
import { Store, type LibraryCache } from "../src/data/store";
import { neighbours, parseRoute } from "../src/nav";

class PrePage extends LitElement {
  override render() {
    return html`<p>page</p>`;
  }
}
customElements.define("af-pre-page", PrePage);

const entry = (key: string, tag = "af-pre-page") => ({
  key,
  def: { tag, load: () => Promise.resolve(), titleKey: "nav.wall" },
  route: { section: "schedules" as const, params: [], path: `/${key}`, query: {} },
  basePath: "/x",
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const layerOf = (outlet: AfRouterOutlet, key: string) => outlet.shadowRoot!.querySelector<HTMLElement>(`section[data-key="${key}"]`);

async function mounted(): Promise<AfRouterOutlet> {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 2));
  const outlet = document.createElement("af-router-outlet") as AfRouterOutlet;
  document.body.append(outlet);
  await outlet.updateComplete;
  await outlet.show(entry("a"), { direction: "none" });
  return outlet;
}

describe("idle pre-render", () => {
  it("renders a neighbour once, then rests it hidden; its visit reuses that view", async () => {
    const outlet = await mounted();
    await outlet.prerender([entry("b")]);
    const b = layerOf(outlet, "b")!;
    expect(b.dataset.state).toBe("hidden");
    const view = b.querySelector("af-pre-page") as PrePage;
    expect(view.shadowRoot?.textContent).toContain("page");
    await outlet.show(entry("b"), { direction: "forward" });
    expect(layerOf(outlet, "b")!.querySelector("af-pre-page")).toBe(view);
    expect(layerOf(outlet, "b")!.dataset.state).toBe("active");
  });

  it("loads the chunk of a neighbour not loaded yet and warms it (the session's first page found none warm)", async () => {
    const outlet = await mounted();
    const tag = "af-pre-late";
    const load = vi.fn(async () => {
      if (!customElements.get(tag)) customElements.define(tag, class extends PrePage {});
    });
    await outlet.prerender([{ ...entry("late", tag), def: { ...entry("late", tag).def, load } }]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(layerOf(outlet, "late")?.dataset.state).toBe("hidden");
    expect(layerOf(outlet, "late")?.querySelector(tag)).not.toBeNull();
  });

  it("skips a page whose chunk fails to load or defines nothing, and a page that already has its layer", async () => {
    const outlet = await mounted();
    const failing = { ...entry("broken", "af-never-1"), def: { ...entry("broken", "af-never-1").def, load: () => Promise.reject(new Error("offline")) } };
    await outlet.prerender([failing, entry("cold", "af-not-defined-yet"), entry("a")]);
    expect(layerOf(outlet, "broken")).toBeNull();
    expect(layerOf(outlet, "cold")).toBeNull();
    expect(outlet.shadowRoot!.querySelectorAll('section[data-key="a"]')).toHaveLength(1);
  });

  it("drops a loaded neighbour that is no longer wanted when its chunk arrives", async () => {
    const outlet = await mounted();
    const tag = "af-pre-slow";
    let arrive = (): void => undefined;
    const load = () =>
      new Promise<void>((ok) => {
        arrive = () => {
          customElements.define(tag, class extends PrePage {});
          ok();
        };
      });
    const first = outlet.prerender([{ ...entry("slow", tag), def: { ...entry("slow", tag).def, load } }]);
    await Promise.resolve();
    void outlet.prerender([entry("b")]);
    arrive();
    await first;
    expect(layerOf(outlet, "slow")).toBeNull();
  });

  it("evicts visited pages before the wanted neighbours", async () => {
    const outlet = await mounted();
    outlet.keepAlive = 3;
    // n1 rendered first, then a page visited after it: plain LRU would drop n1
    await outlet.prerender([entry("n1")]);
    await outlet.show(entry("old"), { direction: "forward" });
    await outlet.show(entry("a"), { direction: "back" });
    await outlet.prerender([entry("n1"), entry("n2")]);
    expect(layerOf(outlet, "old"), "the visited page went").toBeNull();
    expect(layerOf(outlet, "n1")).not.toBeNull();
    expect(layerOf(outlet, "n2")).not.toBeNull();
  });

  it("keeps the page the shown one goes back to, whatever fills the outlet meanwhile", async () => {
    const outlet = await mounted();
    outlet.keepAlive = 3;
    await outlet.show(entry("frame"), { direction: "forward" });
    const frame = layerOf(outlet, "frame");
    outlet.origin = "frame";
    await outlet.show(entry("picture"), { direction: "forward" });
    await outlet.prerender([entry("n1"), entry("n2")]);
    expect(layerOf(outlet, "frame"), "the same page, with its scroll position").toBe(frame);
    outlet.origin = "";
    await outlet.show(entry("other"), { direction: "forward" });
    expect(layerOf(outlet, "frame"), "nothing goes back to it any more").toBeNull();
  });

  it("does nothing on a low end device", async () => {
    const outlet = await mounted();
    vi.stubGlobal("location", { search: "?lowend=1" });
    await outlet.prerender([entry("b")]);
    expect(layerOf(outlet, "b")).toBeNull();
  });
});

describe("pre-render targets", () => {
  it.each([
    ["/wall", ["frames"]],
    ["/frames", ["library", "wall"]],
    ["/frames/AA0000000001", ["frames", "library", "wall"]],
    ["/library", ["schedules", "frames"]],
    ["/schedules", ["activity", "library"]],
    ["/activity", ["settings", "schedules"]],
    ["/settings", ["activity"]],
    ["/onboarding", []],
    ["/kit", []],
  ])("%s: a detail's list, then the next page, then the previous one", (path, want) => {
    expect(neighbours(parseRoute(path))).toEqual(want);
  });

  const cache = (view: string, patch: Partial<LibraryCache> = {}): LibraryCache =>
    ({
      key: `${view}||`,
      images: [],
      cursor: null,
      total: 0,
      loading: false,
      done: true,
      error: null,
      ...patch,
    }) as LibraryCache;
  const store = (isAdmin: boolean, libraries: Record<string, LibraryCache>): Store => {
    const s = new Store();
    (s as unknown as { set(p: object): void }).set({ status: "ready", isAdmin, libraries });
    return s;
  };

  it("pages that render from the bootstrap snapshot are always ready", () => {
    const s = store(false, {});
    for (const id of ["wall", "schedules", "activity", "settings"] as const) expect(localReady(s, id), id).toBe(true);
    expect(localReady(s, "onboarding")).toBe(false);
    expect(localReady(s, "kit")).toBe(false);
  });

  it.each([
    ["nothing loaded", false, {}, false, false],
    ["library loading", false, { "all|||": cache("all", { loading: true }) }, false, false],
    ["library failed", false, { "all|||": cache("all", { error: "x" }) }, false, false],
    ["library loaded", false, { "all|||": cache("all") }, true, true],
    ["admin without trash", true, { "all|||": cache("all") }, true, false],
    ["admin with trash", true, { "all|||": cache("all"), "trash|||": cache("trash") }, true, true],
  ])("frames and library wait for the store's library (%s)", (_n, admin, libs, frames, library) => {
    const s = store(admin, libs as Record<string, LibraryCache>);
    expect(localReady(s, "frames")).toBe(frames);
    expect(localReady(s, "library")).toBe(library);
  });
});

describe("the shell hands the outlet its neighbours and the dock inset", () => {
  const panelWith = async (path: string, holds: (key: string) => boolean) => {
    const { ArtframeStudioPanel } = await import("../src/app-shell");
    const panel = new ArtframeStudioPanel();
    (panel.store as unknown as { set(p: object): void }).set({ status: "ready", isAdmin: false, libraries: {} });
    const asked: string[][] = [];
    const room: number[] = [];
    const outlet = {
      holds,
      prerender: (entries: { key: string }[]) => void asked.push(entries.map((e) => e.key)),
      makeRoom: (change: () => void) => {
        room.push(1);
        change();
      },
    };
    Object.defineProperty(panel, "outlet", { get: () => outlet });
    (panel as unknown as { shownRoute: unknown }).shownRoute = parseRoute(path);
    vi.stubGlobal("requestIdleCallback", (fn: () => void) => fn());
    return { panel: panel as unknown as HTMLElement & { onSettled(): void; onDock(e: CustomEvent<number>): void }, asked, room };
  };

  it.each([
    ["a detail whose list the outlet still holds gets that list, cold store pages are skipped", "/frames/AA1", (k: string) => k === "frames", ["frames", "wall"]],
    ["a detail whose list is gone and not in the store gets no cloud backed page", "/frames/AA1", () => false, ["wall"]],
    ["a section gets its store backed neighbours only", "/schedules", () => false, ["activity"]],
  ])("%s", async (_n, path, holds, want) => {
    const { panel, asked } = await panelWith(path, holds);
    panel.onSettled();
    expect(asked).toEqual([want]);
  });

  it("a docked sheet makes room through the outlet, which sets the inset once", async () => {
    const { panel, room } = await panelWith("/frames", () => false);
    panel.onDock(new CustomEvent("x", { detail: 320 }));
    expect(room).toHaveLength(1);
    expect(panel.style.getPropertyValue("--af-dock-inset")).toBe("320px");
  });
});
