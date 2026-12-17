// @vitest-environment happy-dom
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
});
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
type Inside = {
  addFiles(files: File[]): void;
  jobs: unknown[];
  drag: { over: boolean };
  toolbarSpec(): { actions: { id: string }[] };
};

async function mount(path: string, isAdmin: boolean, size: "wide" | "narrow" = "narrow") {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  (store as unknown as { set(p: object): void }).set({ isAdmin });
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
  return view;
}

const icons = (view: View) => [...view.shadowRoot!.querySelector("af-empty")!.querySelectorAll("af-button")].map((b) => b.getAttribute("icon"));
const png = () => new File([new Uint8Array([1])], "a.png", { type: "image/png" });

describe("library uploads are admin only", () => {
  it("admin: the empty album offers upload, the toolbar has its upload action, files are queued", async () => {
    const view = await mount("/library/album/album-urlaub", true);
    expect(icons(view)).toContain("upload");
    const inside = view as unknown as Inside;
    expect(inside.toolbarSpec().actions.map((a) => a.id)).toContain("upload");
    inside.addFiles([png()]);
    expect(inside.jobs.length).toBe(1);
  });

  it("member: no upload action in the empty album, none in the toolbar, files are not queued, a file drag shows no drop zone", async () => {
    const view = await mount("/library/album/album-urlaub", false);
    expect(icons(view)).not.toContain("upload");
    expect(icons(view)).toContain("library"); // the other action stays
    const inside = view as unknown as Inside;
    expect(inside.toolbarSpec().actions.map((a) => a.id)).not.toContain("upload");
    inside.addFiles([png()]);
    expect(inside.jobs.length).toBe(0);
    const drag = new Event("dragenter") as Event & { dataTransfer: unknown };
    drag.dataTransfer = { types: ["Files"], items: [] };
    window.dispatchEvent(drag);
    expect(inside.drag.over).toBe(false);
  });
});
