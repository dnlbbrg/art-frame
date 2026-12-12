// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { TOOLBAR_EVENT, type ToolbarSpec } from "../../src/views/mobile/chrome";
import "../../src/views/library/strings";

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

/** The narrow library on the mock data; returns the last toolbar spec it handed the shell. */
async function narrowToolbar(path: string): Promise<ToolbarSpec | null> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
  let spec: ToolbarSpec | null = null;
  host.addEventListener(TOOLBAR_EVENT, (e) => (spec = (e as CustomEvent<ToolbarSpec | null>).detail));
  const view = document.createElement("af-view-library") as HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
  return spec;
}

describe("narrow library toolbar", () => {
  it("offers search, select and upload on a list with pictures", async () => {
    const spec = await narrowToolbar("/library");
    expect(spec!.actions.map((a) => a.id)).toEqual(["search", "select", "upload"]);
  });

  it("leaves out search and select in an empty album, keeping upload (5.4.2)", async () => {
    const spec = await narrowToolbar("/library/album/album-urlaub");
    expect(spec!.actions.map((a) => a.id)).toEqual(["upload"]);
  });
});
