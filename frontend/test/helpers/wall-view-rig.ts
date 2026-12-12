import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll } from "vitest";
import { createMockTransport } from "../../src/data/mock";
import type { FixtureName } from "../../src/data/fixtures";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { Store, storeContext } from "../../src/data/store";
import type { AfViewWall } from "../../src/views/wall/wall-view";

/** Shared rig of the wall view tests: a fake ResizeObserver, mounting a wall view on a mock store, and query helpers. */
export class FakeResizeObserver {
  static all: FakeResizeObserver[] = [];
  targets: Element[] = [];
  constructor(readonly callback: () => void) {
    FakeResizeObserver.all.push(this);
  }
  observe(el: Element): void {
    this.targets.push(el);
  }
  unobserve(): void {}
  disconnect(): void {
    this.targets = [];
  }
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../../src/views/wall/wall-view");
});

export const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

export async function mount(fixture: FixtureName, size: PanelSize = "wide", parent: HTMLElement = document.body): Promise<{ view: AfViewWall; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  parent.append(host);
  hosts.push(host);
  await view.updateComplete;
  return { view, store };
}

export const all = (root: ParentNode, selector: string): Element[] => {
  const out = [...root.querySelectorAll(selector)];
  for (const el of root.querySelectorAll("*")) if (el.shadowRoot) out.push(...all(el.shadowRoot, selector));
  return out;
};
export const toolIcons = (view: AfViewWall): string[] => [...view.shadowRoot!.querySelectorAll(".bar .tools af-icon-button")].map((el) => el.getAttribute("icon") ?? "");
export const settle = async (view: AfViewWall): Promise<void> => {
  await view.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await view.updateComplete;
};
