import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll } from "vitest";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import type { Transport } from "../../src/data/transport";
import { setLanguage } from "../../src/i18n";
import type { AfWallPicker } from "../../src/views/wall/wall-picker";
import type { AfViewWall } from "../../src/views/wall/wall-view";

/** Shared rig of the wall screen tests: registers the views, resets the language and removes hosts after each test. */
class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  setLanguage("de", "24");
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  await import("../../src/views/wall/wall-view");
  await import("../../src/views/wall/wall-present");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
  setLanguage("de", "24");
});

export interface Rig {
  host: HTMLElement;
  store: Store;
}

export async function rig(fixture: string, options: { size?: PanelSize; libraryFails?: boolean } = {}): Promise<Rig> {
  const mock = createMockTransport({ delayScale: 0, fixture });
  const transport: Transport = {
    call: (async (type: string, payload: unknown) => {
      if (type === "artframe_studio/library/list" && options.libraryFails) throw new Error("socket closed");
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: (h) => mock.subscribe(h),
    upload: (f, o) => mock.upload(f, o),
    uploadBackground: (f, n, o) => mock.uploadBackground(f, n, o),
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: options.size ?? "wide" });
  document.body.append(host);
  hosts.push(host);
  return { host, store };
}

export const settle = async (el: { updateComplete: Promise<unknown> }): Promise<void> => {
  for (let i = 0; i < 4; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
};

export const all = (root: ParentNode, selector: string): Element[] => {
  const out = [...root.querySelectorAll(selector)];
  for (const el of root.querySelectorAll("*")) if (el.shadowRoot) out.push(...all(el.shadowRoot, selector));
  return out;
};

export async function wall(fixture: string, size: PanelSize = "wide"): Promise<{ view: AfViewWall; store: Store }> {
  const { host, store } = await rig(fixture, { size });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  await settle(view);
  return { view, store };
}

export const headline = (root: ParentNode): string | undefined => all(root, "[data-headline]")[0]?.textContent?.trim();
export const buttons = (root: ParentNode, within = "af-empty"): HTMLElement[] => all(root, `${within} af-button`) as HTMLElement[];
export const label = (b: HTMLElement | undefined): string | undefined => b?.textContent?.trim();

export async function picker(fixture: string, setup: (p: AfWallPicker) => void = () => {}, options: { libraryFails?: boolean } = {}): Promise<{ el: AfWallPicker; store: Store }> {
  const { host, store } = await rig(fixture, options);
  const el = document.createElement("af-wall-picker") as AfWallPicker;
  el.frameId = store.state.frames[0]!.info.device_id;
  setup(el);
  host.append(el);
  await import("../../src/views/wall/wall-picker");
  await settle(el);
  await settle(el);
  return { el, store };
}
