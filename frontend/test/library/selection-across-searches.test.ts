// @vitest-environment happy-dom
// A selection made over two searches keeps every picture: the store drops the first search's pictures when the second
// loads, but trashing, sending and the bar's mix still count both.
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { keepEntries } from "../../src/views/library/selection-entries";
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

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean>; onSearch: (value: string) => void };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount() {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "libraryBeyondFirstPage" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute("/library");
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view };
}

describe("a selection across two searches", () => {
  it("sends both pictures to the trash and counts both, although the first search is gone from the store", async () => {
    const { store, view } = await mount();
    // two uploads older than the first page: only their searches ever load them
    const older = (await createMockTransport({ delayScale: 0, fixture: "libraryBeyondFirstPage" }).call("artframe_studio/library/list", { limit: 100 })).images;
    const [a, b] = older.filter((i) => i.source === "upload" && i.title).slice(2, 4);
    const grid = (): Element => view.shadowRoot!.querySelector("lib-grid")!;
    const select = (ids: string[]): void => void grid().dispatchEvent(new CustomEvent("lib-select", { detail: new Set(ids), bubbles: true, composed: true }));

    view.onSearch(a!.title!);
    await settle(view);
    select([a!.id]);
    await settle(view);
    view.onSearch(b!.title!);
    await settle(view);
    expect(store.image(a!.id)).toBeUndefined();
    select([a!.id, b!.id]);
    await settle(view);
    expect(view.shadowRoot!.querySelector(".selbar .n")!.textContent).toContain("2 ausgewählt");

    const trash = vi.spyOn(store.actions, "trashImages");
    (view.shadowRoot!.querySelector('.selbar [data-action="trash"]') as HTMLElement).click();
    await settle(view);
    expect(trash).toHaveBeenCalledWith([a!.id, b!.id]);
    expect(store.state.toasts.map((x) => x.text)).toContain("2 Bilder in den Papierkorb gelegt");
  });
});

describe("keepEntries", () => {
  const entry = (id: string, title: string) => ({ id, title }) as never;
  it("takes the loaded entry first, keeps the old one for a picture no longer loaded and drops what left the selection", () => {
    const prev = new Map([
      ["a", entry("a", "old a")],
      ["c", entry("c", "old c")],
    ]);
    const loaded = new Map([
      ["b", entry("b", "new b")],
      ["a", entry("a", "new a")],
    ]);
    const next = keepEntries(prev, new Set(["a", "b", "x"]), (id) => loaded.get(id));
    expect([...next].map(([id, e]) => [id, (e as { title: string }).title])).toEqual([
      ["a", "new a"],
      ["b", "new b"],
    ]);
    expect([...keepEntries(prev, new Set(["c"]), () => undefined).keys()]).toEqual(["c"]);
  });
});
