// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

// img-0007 is a protected copy of a frame picture in the demo library: trashing it asks first.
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
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function askToTrash(admin: boolean) {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  store.state = { ...store.state, isAdmin: admin };
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute("/library/image/img-0007");
  host.append(view);
  document.body.append(host);
  await settle(view);
  const viewer = view.shadowRoot!.querySelector("lib-viewer") as HTMLElement & { updateComplete: Promise<boolean> };
  await viewer.updateComplete;
  viewer.shadowRoot!.querySelector("af-menu")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
  await settle(view);
  const confirm = view.shadowRoot!.querySelector("af-confirm")!;
  const remove = vi.spyOn(store.actions, "deleteOnFrame");
  return { store, view, confirm, remove, box: confirm.querySelector("af-checkbox") };
}

describe("trashing a frame copy: also delete the picture from the frame", () => {
  it("offers an unchecked box that names the frames, and trashes only the copy when left alone", async () => {
    const { store, view, confirm, remove, box } = await askToTrash(true);
    const frames = [...new Set(store.image("img-0007")!.origins.map((o) => store.frameName(o.device_id)))];
    expect(box).not.toBeNull();
    expect(box!.hasAttribute("checked")).toBe(false);
    expect(box!.getAttribute("label")).toMatch(/^Auch von .+ löschen$/);
    for (const name of frames) expect(box!.getAttribute("label")).toContain(name);
    confirm.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(view);
    expect(store.image("img-0007")?.trashed_at).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
  });

  it("deletes the picture from each frame by its library copy once the box is ticked", async () => {
    const { store, view, confirm, remove, box } = await askToTrash(true);
    box!.dispatchEvent(new CustomEvent("af-change", { detail: true }));
    await settle(view);
    expect(confirm.querySelector("af-checkbox")!.hasAttribute("checked")).toBe(true);
    confirm.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(view);
    const frames = new Set(
      store
        .image("img-0007")!
        .origins.filter((o) => !o.removed_at && o.album_id !== null)
        .map((o) => o.device_id),
    );
    expect(frames.size).toBeGreaterThan(0);
    expect(remove.mock.calls.map((c) => c[0]).sort()).toEqual([...frames].sort());
    expect(remove.mock.calls.every((c) => (c[1] as { image_id: string }).image_id === "img-0007")).toBe(true);
  });

  it("offers nothing to a user who is no admin", async () => {
    const { box } = await askToTrash(false);
    expect(box).toBeNull();
  });
});
