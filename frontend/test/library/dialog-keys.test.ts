// @vitest-environment happy-dom
// A dialog opened from a picture or from a selection owns the keys: Escape closes only the dialog, the arrows and
// Ctrl+A do nothing to the page behind it, and the next Escape then works on the page again.
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
}, 30_000);
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount(path: string) {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  const navigations: string[] = [];
  host.addEventListener("af-navigate", (e) => navigations.push((e as CustomEvent<string>).detail));
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view, navigations };
}

const key = (k: string, init: KeyboardEventInit = {}): KeyboardEvent => new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, ...init });
const albumDialog = (view: View): Element => view.shadowRoot!.querySelector('af-dialog[heading="Zu Album"]')!;
const buttonNamed = (root: ParentNode, name: string): HTMLElement => [...root.querySelectorAll<HTMLElement>("af-button")].find((b) => b.textContent?.trim() === name)!;

describe("keys while the album dialog is open", () => {
  it("Escape closes only the dialog and leaves the open picture, the next Escape closes the picture", async () => {
    const { view, navigations } = await mount("/library/image/img-0001");
    const viewer = view.shadowRoot!.querySelector("lib-viewer")!;
    buttonNamed(viewer.shadowRoot!, "Zu Album").click();
    await settle(view);
    expect(albumDialog(view).hasAttribute("open")).toBe(true);

    window.dispatchEvent(key("Escape"));
    window.dispatchEvent(key("ArrowRight"));
    await settle(view);
    expect(albumDialog(view).hasAttribute("open")).toBe(false);
    expect(navigations).toEqual([]);

    window.dispatchEvent(key("Escape"));
    await settle(view);
    expect(navigations).toEqual(["/library"]);
  });

  it("Escape closes only the dialog and keeps the selection, and Ctrl+A selects nothing more behind it", async () => {
    const { view } = await mount("/library");
    const grid = view.shadowRoot!.querySelector("lib-grid")!;
    grid.dispatchEvent(new CustomEvent("lib-select", { detail: new Set(["img-0001"]), bubbles: true, composed: true }));
    await settle(view);
    const bar = view.shadowRoot!.querySelector(".selbar")!;
    (bar.querySelector('[data-action="album"]') as HTMLElement).click();
    await settle(view);
    expect(albumDialog(view).hasAttribute("open")).toBe(true);

    window.dispatchEvent(key("a", { ctrlKey: true }));
    window.dispatchEvent(key("Escape"));
    await settle(view);
    expect(albumDialog(view).hasAttribute("open")).toBe(false);
    expect(view.shadowRoot!.querySelector(".selbar .n")!.textContent).toContain("1 ausgewählt");
  });
});
