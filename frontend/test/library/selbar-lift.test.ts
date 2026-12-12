// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext, type PanelSize } from "../../src/data/layout";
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
  // The shell without its own rendering: only its class and a shadow root for the outlet matter here.
  const { ArtframeStudioPanel } = await import("../../src/app-shell");
  customElements.define(
    "af-test-panel",
    class extends ArtframeStudioPanel {
      override connectedCallback(): void {}
      override disconnectedCallback(): void {}
    },
  );
});
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean>; selected: ReadonlySet<string>; hass(): unknown };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

/** The library as the shell holds it: panel shadow root > router outlet shadow root > view. */
async function mountInOutlet(size: PanelSize) {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const panel = document.createElement("af-test-panel") as HTMLElement & { hass?: unknown };
  panel.hass = { language: "de" };
  const outlet = document.createElement("div");
  panel.attachShadow({ mode: "open" }).append(outlet);
  new ContextProvider(outlet, { context: storeContext, initialValue: store });
  new ContextProvider(outlet, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute("/library");
  outlet.attachShadow({ mode: "open" }).append(view);
  document.body.append(panel);
  await settle(view);
  return { store, panel, view };
}

describe("selection bar inside the router outlet", () => {
  for (const size of ["narrow", "medium", "wide"] as const) {
    it(`lifts the dock and the toasts on the panel, not on the outlet (${size})`, async () => {
      const { store, panel, view } = await mountInOutlet(size);
      const lift = () => panel.style.getPropertyValue("--af-selbar-lift");
      expect(lift()).toBe("");
      const id = Object.values(store.state.libraries).flatMap((c) => c.images)[0]!.id;
      view.selected = new Set([id]);
      await settle(view);
      expect(view.shadowRoot!.querySelector(".selbar")).not.toBeNull();
      expect(lift()).not.toBe("");
      expect((panel.shadowRoot!.firstElementChild as HTMLElement).style.getPropertyValue("--af-selbar-lift")).toBe("");
      view.selected = new Set();
      await settle(view);
      expect(lift()).toBe("");
    });
  }

  it("reads hass from the panel, past the outlet", async () => {
    const { panel, view } = await mountInOutlet("wide");
    expect(view.hass()).toBe((panel as unknown as { hass: unknown }).hass);
  });
});
