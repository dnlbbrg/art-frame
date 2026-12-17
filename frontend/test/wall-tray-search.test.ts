// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { deepActiveElement } from "../src/styles/focus";
import type { AfViewWall } from "../src/views/wall/wall-view";
import type { AfWallPicker } from "../src/views/wall/wall-picker";

/** The tray's image search (it must never be stuck open): every way out of it. */

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../src/views/wall/wall-view");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
  vi.restoreAllMocks();
});

const settle = async (el: { updateComplete: Promise<unknown> }): Promise<void> => {
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
};

async function mount(): Promise<{ view: AfViewWall; store: Store; phase: ContextProvider<typeof layerPhaseContext> }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const phase = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await settle(view);
  await settle(view);
  return { view, store, phase };
}

const trayOf = (view: AfViewWall): AfWallPicker => view.shadowRoot!.querySelector<AfWallPicker>("af-wall-picker.tray")!;
const toggleOf = (tray: AfWallPicker): HTMLElement & { icon: string; label: string } => tray.shadowRoot!.querySelector(".search-toggle")!;
const fieldOf = (tray: AfWallPicker): HTMLElement | null => tray.shadowRoot!.querySelector("af-field");
const isOpen = (tray: AfWallPicker): boolean => fieldOf(tray) !== null;

async function openSearch(tray: AfWallPicker): Promise<void> {
  toggleOf(tray).click();
  await settle(tray);
  expect(isOpen(tray)).toBe(true);
}

describe("wall tray search", () => {
  it("starts closed after a reload: the album menu and the search button, no field", async () => {
    const { view } = await mount();
    const tray = trayOf(view);
    expect(isOpen(tray)).toBe(false);
    expect(tray.shadowRoot!.querySelector("af-menu")).not.toBeNull();
    expect(toggleOf(tray).icon).toBe("search");
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it("shows a visible close button labelled Close while open", async () => {
    const { view } = await mount();
    const tray = trayOf(view);
    await openSearch(tray);
    const toggle = toggleOf(tray);
    expect(toggle.icon).toBe("close");
    expect(toggle.label).toBe("Close");
  });

  it("closes with the same button that opened it and returns focus to it", async () => {
    const { view } = await mount();
    const tray = trayOf(view);
    const opener = toggleOf(tray);
    await openSearch(tray);
    expect(toggleOf(tray)).toBe(opener);
    opener.click();
    await settle(tray);
    expect(isOpen(tray)).toBe(false);
    expect(tray.shadowRoot!.querySelector("af-menu"), "the album menu is back").not.toBeNull();
    expect(deepActiveElement()).toBe(opener.shadowRoot!.querySelector("button"));
  });

  it("closes on Escape from the field, returns focus and leaves the frame selection alone", async () => {
    const { view } = await mount();
    const tray = trayOf(view);
    (view as unknown as { selectedId: string }).selectedId = "frame-a";
    await openSearch(tray);
    const input = fieldOf(tray)!.shadowRoot!.querySelector("input")!;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(tray);
    expect(isOpen(tray)).toBe(false);
    expect(deepActiveElement()).toBe(toggleOf(tray).shadowRoot!.querySelector("button"));
    expect((view as unknown as { selectedId: string }).selectedId).toBe("frame-a");
  });

  it("closes on Escape from the close button too", async () => {
    const { view } = await mount();
    const tray = trayOf(view);
    await openSearch(tray);
    toggleOf(tray)
      .shadowRoot!.querySelector("button")!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    await settle(tray);
    expect(isOpen(tray)).toBe(false);
  });

  it("closes after a successful send, stays open after a failed one", async () => {
    const { view, store } = await mount();
    const tray = trayOf(view);
    const send = vi.spyOn(store.actions, "send").mockRejectedValueOnce(new Error("offline"));
    await openSearch(tray);
    expect(await tray.send("img-1", "frame-a")).toBe(false);
    await settle(tray);
    expect(isOpen(tray)).toBe(true);
    send.mockResolvedValueOnce(undefined as never);
    expect(await tray.send("img-1", "frame-a")).toBe(true);
    await settle(tray);
    expect(isOpen(tray)).toBe(false);
  });

  it("closes when the place tab switches", async () => {
    const { view, store } = await mount();
    const tray = trayOf(view);
    await openSearch(tray);
    const shown = (view as unknown as { shownPlace: string }).shownPlace;
    const other = store.state.places.find((p) => p.id !== shown)!;
    (view as unknown as { skipFade: boolean }).skipFade = true;
    view.route = { section: "wall", params: [other.id], path: `/wall/${other.id}`, query: {} };
    await settle(view);
    await settle(view);
    expect((view as unknown as { shownPlace: string }).shownPlace).toBe(other.id);
    expect(isOpen(trayOf(view))).toBe(false);
  });

  it("closes when the user leaves the view, so it is closed on the way back", async () => {
    const { view, phase } = await mount();
    const tray = trayOf(view);
    await openSearch(tray);
    phase.setValue("outgoing");
    await settle(view);
    phase.setValue("active");
    await settle(view);
    await settle(tray);
    expect(isOpen(trayOf(view))).toBe(false);
  });
});
