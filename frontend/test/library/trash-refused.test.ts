// @vitest-environment happy-dom
// A picture the backend keeps (a delivery still needs it) is not reported as moved: it stays in the grid and in the
// viewer, no undo is offered, and a sentence of its own names it.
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
type Menu = HTMLElement & { items: { id: string }[] };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

/** A library whose backend keeps `kept` in the library when asked to trash it, like a picture pinned by a delivery. */
async function mount(path: string, kept: string[]) {
  const mock = createMockTransport({ delayScale: 0 });
  const transport = {
    ...mock,
    call: (async (type: string, payload: { image_ids?: string[] }) => {
      if (type !== "artframe_studio/library/trash") return mock.call(type as never, payload as never);
      const ask = (payload.image_ids ?? []).filter((id) => !kept.includes(id));
      return mock.call(type as never, { image_ids: ask } as never);
    }) as typeof mock.call,
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view };
}

const texts = (store: Store): { text: string; undo: boolean }[] => store.state.toasts.map((x) => ({ text: x.text, undo: !!x.action }));

describe("trashing a picture the backend keeps", () => {
  it("says it stays, offers no undo, keeps the viewer and the picture in the library", async () => {
    const probe = await mount("/library", []);
    const target = probe.store.library({ view: "all" })!.images.find((i) => !i.protected)!;
    document.body.replaceChildren();
    const { store, view } = await mount(`/library/image/${target.id}`, [target.id]);
    const viewer = view.shadowRoot!.querySelector("lib-viewer")!;
    (viewer.shadowRoot!.querySelector("af-menu") as Menu).dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
    await settle(view);

    const shown = texts(store);
    expect(shown.some((x) => x.text.includes("in den Papierkorb gelegt"))).toBe(false);
    expect(shown.some((x) => x.undo)).toBe(false);
    expect(shown.map((x) => x.text)).toContain(`„${target.title}“ wird gerade für einen Rahmen gebraucht und bleibt in der Bibliothek.`);
    expect(store.image(target.id)?.trashed_at ?? null).toBeNull();
    expect(view.shadowRoot!.querySelector("lib-viewer")).not.toBeNull();
  });

  it("moves the rest of a selection, undoes only that part and names the one that stayed", async () => {
    const probe = await mount("/library", []);
    const [a, b] = probe.store.library({ view: "all" })!.images.filter((i) => !i.protected);
    document.body.replaceChildren();
    const { store, view } = await mount("/library", [b!.id]);
    const bar = view.shadowRoot!.querySelector("lib-grid")!;
    bar.dispatchEvent(new CustomEvent("lib-trash", { detail: [a!.id, b!.id], bubbles: true, composed: true }));
    await settle(view);

    const shown = texts(store);
    expect(shown.find((x) => x.undo)?.text).toBe("Bild in den Papierkorb gelegt");
    expect(shown.map((x) => x.text)).toContain(`„${b!.title}“ wird gerade für einen Rahmen gebraucht und bleibt in der Bibliothek.`);
    expect(store.image(a!.id)?.trashed_at).toBeTruthy();
    expect(store.image(b!.id)?.trashed_at ?? null).toBeNull();
  });
});
