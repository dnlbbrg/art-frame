// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

// A tab open across an update asks for the chunk the update removed: the first load of the import dialog fails.
const chunk = vi.hoisted(() => ({ fail: true }));
vi.mock("../../src/views/library/lib-import", async (actual) => {
  if (chunk.fail) {
    chunk.fail = false;
    throw new TypeError("Failed to fetch dynamically imported module");
  }
  return actual();
});

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean>; renderRoot: HTMLElement | DocumentFragment };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

describe("library parts that load on first use", () => {
  it("answers the next click when the import chunk failed to load", async () => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    const view = document.createElement("af-view-library") as View;
    view.route = parseRoute("/library");
    host.append(view);
    document.body.append(host);
    await settle(view);
    const button = (): HTMLElement => [...view.renderRoot.querySelectorAll<HTMLElement>("af-button")].find((b) => b.textContent?.trim() === "Aus Medien importieren")!;
    const dialog = (): HTMLElement => view.renderRoot.querySelector("lib-import")!;

    button().click();
    await settle(view);
    expect(customElements.get("lib-import")).toBeUndefined();
    expect(dialog().hasAttribute("open")).toBe(false);
    const toast = store.state.toasts.at(-1);
    expect(toast?.text).toBe("Das ließ sich nicht öffnen. Lade die Seite neu.");
    expect(toast?.action?.label).toBe("Neu laden");

    button().click();
    await settle(view);
    expect(customElements.get("lib-import")).toBeDefined();
    expect(dialog() instanceof customElements.get("lib-import")!).toBe(true);
    // shortcut: happy-dom skips attributeChangedCallback for attributes present at upgrade, so the open property stays false here
    // although browsers open it (checked in Chromium and WebKit); assert the property once happy-dom upgrades like the standard.
    expect(dialog().hasAttribute("open")).toBe(true);
  });
});
