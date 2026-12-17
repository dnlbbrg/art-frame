// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfViewWall } from "../src/views/wall/wall-view";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  (HTMLElement.prototype as { setPointerCapture?: unknown }).setPointerCapture ??= () => undefined;
  await import("../src/views/wall/wall-view");
  setLanguage("de", "24");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  (document.activeElement as HTMLElement | null)?.blur?.();
  for (const h of hosts.splice(0)) h.remove();
});

const settle = async (el: { updateComplete: Promise<unknown> }): Promise<void> => {
  for (let i = 0; i < 4; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
};

async function mount(size: PanelSize): Promise<AfViewWall> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await settle(view);
  return view;
}

describe("the wall presentation is a modal dialog", () => {
  for (const size of ["wide", "narrow"] as const) {
    it(`${size}: the wall page under it takes no focus while it shows, and gets it back after`, async () => {
      const view = await mount(size);
      const page = view.shadowRoot!.querySelector(".page")!;
      expect(page.hasAttribute("inert")).toBe(false);
      await (view as unknown as { present(): Promise<void> }).present();
      await settle(view);
      expect(view.shadowRoot!.querySelector("af-wall-present")).not.toBeNull();
      expect(view.shadowRoot!.querySelector(".page")!.hasAttribute("inert")).toBe(true);
      await (view as unknown as { exitPresent(): Promise<void> }).exitPresent();
      await settle(view);
      expect(view.shadowRoot!.querySelector(".page")!.hasAttribute("inert")).toBe(false);
    });
  }
});
