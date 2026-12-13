// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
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
  for (let i = 0; i < 20; i += 1) {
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
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view, trash: vi.spyOn(store.actions, "trashImages") };
}

type Viewer = HTMLElement & { updateComplete: Promise<boolean> };
type Menu = HTMLElement & { items: { id: string }[] };

describe("a protected frame copy opened in the library", () => {
  // img-0007 is a protected copy of a frame picture in the demo library
  it("keeps Bearbeiten enabled and asks before it goes to the trash, then it can be restored", async () => {
    const { store, view, trash } = await mount("/library/image/img-0007");
    const viewer = view.shadowRoot!.querySelector("lib-viewer") as Viewer;
    await viewer.updateComplete;
    const copy = store.image("img-0007")!;
    expect([copy.protected, copy.source]).toEqual([true, "frame_import"]);

    const edit = [...viewer.shadowRoot!.querySelectorAll<HTMLElement>("af-button")].find((b) => b.textContent?.trim() === "Bearbeiten")!;
    expect(edit.hasAttribute("disabled")).toBe(false);

    const menu = viewer.shadowRoot!.querySelector("af-menu") as Menu;
    expect(menu.items.map((i) => i.id)).toContain("trash");
    menu.dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
    await settle(view);

    // nothing moved yet: the confirmation says what the copy is and that the trash keeps it
    expect(trash).not.toHaveBeenCalled();
    const confirm = view.shadowRoot!.querySelector("af-confirm")!;
    expect(confirm.hasAttribute("open")).toBe(true);
    expect(confirm.getAttribute("heading")).toBe("Diese Kopie in den Papierkorb legen?");
    const frames = [...new Set((copy.origins ?? []).map((o) => store.frameName(o.device_id)))];
    expect(frames.length).toBeGreaterThan(0);
    for (const name of frames) expect(confirm.getAttribute("text")).toContain(name);
    expect(confirm.getAttribute("text")).toMatch(/Kopie eines Bildes auf .+ lässt sich wiederherstellen\.$/);

    confirm.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(view);
    expect(trash).toHaveBeenCalledWith(["img-0007"]);
    expect(store.image("img-0007")?.trashed_at).toBeTruthy();
    await store.actions.restoreImages(["img-0007"]);
    expect(store.image("img-0007")?.trashed_at).toBeFalsy();
  });

  it("does not move a copy whose confirmation is cancelled", async () => {
    const { view, trash } = await mount("/library/image/img-0007");
    const viewer = view.shadowRoot!.querySelector("lib-viewer") as Viewer;
    (viewer.shadowRoot!.querySelector("af-menu") as Menu).dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
    await settle(view);
    view.shadowRoot!.querySelector("af-confirm")!.dispatchEvent(new CustomEvent("af-cancel"));
    await settle(view);
    expect(trash).not.toHaveBeenCalled();
    expect(view.shadowRoot!.querySelector("af-confirm")!.hasAttribute("open")).toBe(false);
  });
});
