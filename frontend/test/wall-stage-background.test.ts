// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { DUR } from "../src/styles/motion";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { markDecoded, resetPreload } from "../src/views/wall/preload";
import type { AfWallStage } from "../src/views/wall/wall-stage";

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe(): void {}
    disconnect(): void {}
  };
  await import("../src/views/wall/wall-stage");
});

afterEach(() => {
  document.body.innerHTML = "";
  resetPreload();
});

async function mount(background: string): Promise<AfWallStage> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  const stage = document.createElement("af-wall-stage") as AfWallStage;
  stage.background = background;
  host.append(stage);
  document.body.append(host);
  await stage.updateComplete;
  return stage;
}

const layers = (stage: AfWallStage): { cls: string; loaded: boolean }[] =>
  [...stage.shadowRoot!.querySelectorAll(".bg")].map((bg) => ({ cls: bg.className.replace(/\s+/g, " ").trim(), loaded: !!bg.querySelector("img.loaded") }));

describe("stage background (WALL-4)", () => {
  it("fades in a background it has not seen, over the previous one", async () => {
    const stage = await mount("one.jpg");
    expect(layers(stage)).toEqual([{ cls: "bg current", loaded: false }]);
    stage.background = "two.jpg";
    await stage.updateComplete;
    expect(layers(stage)).toEqual([
      { cls: "bg prev", loaded: false },
      { cls: "bg current", loaded: false },
    ]);
  });

  it("shows a decoded background at once, with no previous layer to cross-fade from", async () => {
    markDecoded("two.jpg");
    const stage = await mount("one.jpg");
    stage.background = "two.jpg";
    await stage.updateComplete;
    expect(layers(stage)).toEqual([{ cls: "bg current", loaded: true }]);
  });

  it("remembers a background once its image has loaded", async () => {
    const stage = await mount("one.jpg");
    stage.shadowRoot!.querySelector(".bg.current img")!.dispatchEvent(new Event("load"));
    await stage.updateComplete;
    const other = await mount("one.jpg");
    expect(layers(other)).toEqual([{ cls: "bg current", loaded: true }]);
  });

  it("draws plain paper without a background", async () => {
    const stage = await mount("");
    expect(stage.shadowRoot!.querySelector(".bg .plain")).not.toBeNull();
  });
});

describe("stage labels", () => {
  let store: Store;

  async function stageWithFrames(): Promise<{ stage: AfWallStage; ids: string[] }> {
    const stage = await mount("one.jpg");
    store = (stage as unknown as { store: { value: Store } }).store.value;
    const seen = new Set<string>();
    const placements = store.state.places
      .flatMap((p) => p.placements)
      .filter((p) => !seen.has(p.device_id) && seen.add(p.device_id))
      .slice(0, 4);
    stage.placements = placements;
    await stage.updateComplete;
    return { stage, ids: placements.map((p) => p.device_id) };
  }
  const labels = (stage: AfWallStage): HTMLElement[] => [...stage.shadowRoot!.querySelectorAll<HTMLElement>("af-wall-label")];
  const shown = (stage: AfWallStage): string[] =>
    labels(stage)
      .filter((l) => l.classList.contains("on"))
      .map((l) => l.dataset.id ?? "");
  const hover = (stage: AfWallStage, id: string, type = "pointerenter", pointerType = "mouse"): void => {
    const e = new Event(type) as Event & { pointerType: string };
    e.pointerType = pointerType;
    stage.shadowRoot!.querySelector(`.slot[data-id="${id}"]`)!.dispatchEvent(e);
  };

  afterEach(() => vi.useRealTimers());

  it("keeps every label in the DOM and shows none at rest", async () => {
    const { stage, ids } = await stageWithFrames();
    expect(labels(stage).map((l) => l.dataset.id)).toEqual(ids);
    expect(shown(stage)).toEqual([]);
  });

  it("shows a hovered frame's label after the 60 ms dwell and not before, and hides it after the 120 ms grace", async () => {
    const { stage, ids } = await stageWithFrames();
    vi.useFakeTimers();
    hover(stage, ids[0]!);
    vi.advanceTimersByTime(DUR.dwell - 1);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
    vi.advanceTimersByTime(1);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[0]]);
    hover(stage, ids[0]!, "pointerleave");
    vi.advanceTimersByTime(DUR.hold - 1);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[0]]);
    vi.advanceTimersByTime(1);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
  });

  it("does not follow a touch pointer: a tap selects instead", async () => {
    const { stage, ids } = await stageWithFrames();
    vi.useFakeTimers();
    hover(stage, ids[0]!, "pointerenter", "touch");
    vi.advanceTimersByTime(500);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
  });

  it("shows at once on keyboard focus (focus-visible) and not on a click focus", async () => {
    const { stage, ids } = await stageWithFrames();
    const hit = stage.shadowRoot!.querySelector<HTMLElement>(`.slot[data-id="${ids[0]}"] .hit`)!;
    const visible = vi.spyOn(hit, "matches").mockReturnValue(false);
    hit.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
    visible.mockReturnValue(true);
    hit.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[0]]);
    hit.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
  });

  it("shows the selected frame's label, and a cleared selection (Escape) hides it", async () => {
    const { stage, ids } = await stageWithFrames();
    stage.selected = ids[1]!;
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[1]]);
    stage.selected = "";
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
  });

  it("never shows more than the selected, the focused and the hovered label", async () => {
    const { stage, ids } = await stageWithFrames();
    vi.useFakeTimers();
    stage.selected = ids[0]!;
    const hit = stage.shadowRoot!.querySelector<HTMLElement>(`.slot[data-id="${ids[1]}"] .hit`)!;
    vi.spyOn(hit, "matches").mockReturnValue(true);
    hit.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    hover(stage, ids[2]!);
    vi.advanceTimersByTime(DUR.dwell);
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[0], ids[1], ids[2]]);
    expect(labels(stage).filter((l) => l.classList.contains("on"))).toHaveLength(3);
    expect(ids.length).toBeGreaterThan(3);
  });

  it("hides every label while a frame is dragged or resized", async () => {
    const { stage, ids } = await stageWithFrames();
    stage.selected = ids[0]!;
    await stage.updateComplete;
    expect(shown(stage)).toEqual([ids[0]]);
    (stage as unknown as { dragging: string }).dragging = ids[0]!;
    await stage.updateComplete;
    expect(shown(stage)).toEqual([]);
  });

  it("draws the corner mark for a failed frame only; an offline frame carries its mark on the picture", async () => {
    const { stage, ids } = await stageWithFrames();
    const online = store.state.frames.map((f) => ({ ...f, status: f.status && { ...f.status, online: true } }));
    (store as unknown as { set(p: object): void }).set({ frames: online, deliveries: [] });
    await stage.updateComplete;
    expect(stage.shadowRoot!.querySelectorAll(".mark")).toHaveLength(0);
    const frames = online.map((f) => (f.info.device_id === ids[0] ? { ...f, status: { ...f.status!, online: false } } : f));
    const failed = { id: "d-failed", device_id: ids[1], phase: "failed" } as DeliveryEntry;
    (store as unknown as { set(p: object): void }).set({ frames, deliveries: [failed] });
    await stage.updateComplete;
    const marks = [...stage.shadowRoot!.querySelectorAll<HTMLElement>(".mark")];
    expect(marks.map((m) => [...m.classList].filter((c) => c !== "mark")[0])).toEqual(["failed"]);
    expect(marks.every((m) => m.getAttribute("aria-hidden") === "true")).toBe(true);
    const offline = stage.shadowRoot!.querySelector(`.slot[data-id="${ids[0]}"] af-frame`)!;
    expect(offline.getAttribute("state")).toBe("offline");
    expect(offline.hasAttribute("no-chip")).toBe(false);
  });

  it("names the room in the frame's accessible name, and nothing extra without an area", async () => {
    const { stage, ids } = await stageWithFrames();
    const name = (id: string): string => stage.shadowRoot!.querySelector(`.slot[data-id="${id}"] .hit`)!.getAttribute("aria-label") ?? "";
    const home = {
      floors: [],
      areas: [{ area_id: "room-a", name: "Büro", icon: null, picture: null, floor_id: null }],
      labels: [],
    };
    const frames = store.state.frames.map((f) => (f.info.device_id === ids[0] ? { ...f, info: { ...f.info, area_id: "room-a" } } : f));
    (store as unknown as { set(p: object): void }).set({ frames, home });
    await stage.updateComplete;
    expect(name(ids[0]!)).toContain("Büro");
    expect(name(ids[1]!)).not.toContain("Büro");
  });

  it("hangs a chosen frame's ring from the neutral wall tokens, with a white edge", async () => {
    const { stage } = await stageWithFrames();
    const ctor = stage.constructor as unknown as { elementStyles: { cssText: string }[] };
    const css = ctor.elementStyles.map((x) => x.cssText).join("\n");
    const ring = /\.slot\.selected::after \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(ring).toContain("outline: var(--af-rule-w) solid var(--af-wall-selected)");
    expect(ring).toContain("var(--af-wall-selected-edge)");
    expect(ring).not.toContain("--af-accent");
  });
});

describe("stage frames at full strength when the stage only shows the wall", () => {
  async function frames(interactive: boolean, editing: boolean): Promise<string[]> {
    const stage = await mount("one.jpg");
    // the token the disabled dim reads; tokens.css is not loaded here
    stage.parentElement!.style.setProperty("--af-disabled-opacity", "0.42");
    const store = (stage as unknown as { store: { value: Store } }).store.value;
    stage.placements = store.state.places[0]!.placements;
    stage.interactive = interactive;
    stage.editing = editing;
    await stage.updateComplete;
    const hits = [...stage.shadowRoot!.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>(".hit")];
    await Promise.all(hits.map((h) => h.updateComplete));
    expect(hits.length).toBeGreaterThan(0);
    return hits.map((h) => getComputedStyle(h).opacity);
  }

  it("never dims the frames of a presentation (a non-interactive stage)", async () => {
    expect(new Set(await frames(false, false))).toEqual(new Set(["1"]));
  });

  it("keeps the disabled dim on an editor that waits", async () => {
    expect(new Set(await frames(false, true))).toEqual(new Set(["0.42"]));
  });
});
