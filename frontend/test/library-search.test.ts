// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../src/api/contract";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import { foldText, sortImages } from "../src/views/library/logic";
import "../src/views/library/strings";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../src/views/library/library-view");
});
afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean>; onSearch: (value: string) => void; search: string };

async function settle(view: View, rounds = 20): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function started(): Promise<Store> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  return store;
}

async function mount(path = "/library"): Promise<{ store: Store; view: View }> {
  const store = await started();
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

const root = (view: View): ShadowRoot => view.shadowRoot!;
const empty = (view: View): HTMLElement | null => root(view).querySelector("af-empty");
const tiles = (view: View): string[] =>
  [...(root(view).querySelector("lib-grid")?.shadowRoot?.querySelectorAll<HTMLElement>(".caption .name") ?? [])].map((n) => n.dataset.title ?? "");
const fact = (view: View): string => root(view).querySelector("af-page-header")?.getAttribute("fact") ?? "";
const sortLabel = (view: View): string => (root(view).querySelector("af-menu[label='Sortieren'] af-button[slot='trigger']")?.textContent ?? "").trim();

async function search(view: View, value: string): Promise<void> {
  view.onSearch(value);
  await settle(view, 30);
}

describe("library search", () => {
  it("folds case and accents like the backend", () => {
    expect(foldText("Hügel am ABEND")).toBe("hugel am abend");
    expect(foldText("Straße")).toBe("strasse");
    expect(foldText("IMG_0042")).toBe("img 0042");
  });

  it("finds a title without its umlaut and ANDs the words", async () => {
    const { view } = await mount();
    await search(view, "  dunen   SYLT ");
    expect(tiles(view)).toEqual(["Dünen bei Sylt"]);
    await search(view, "wustenstrasse");
    expect(tiles(view)).toEqual(["Wüstenstraße"]);
    await search(view, "dunen fjord");
    expect(tiles(view)).toEqual([]);
  });

  it("finds pictures by the album they are in", async () => {
    const { view } = await mount();
    await search(view, "reisen");
    expect(tiles(view)).toContain("Dünen bei Sylt");
    expect(tiles(view)).not.toContain("Blaue Stunde");
  });

  it("the empty result names the search and its action clears it", async () => {
    const { view } = await mount();
    const all = tiles(view).length;
    await search(view, "Qwertz");
    expect(empty(view)?.getAttribute("headline")).toBe("Keine Bilder zu „Qwertz“");
    expect(empty(view)?.getAttribute("text")).toBe(
      "Gesucht wird in Titeln, Dateinamen, Alben, Fotografen und Rahmennamen. Prüfe die Schreibweise oder nimm weniger Wörter.",
    );
    const clear = [...empty(view)!.querySelectorAll<HTMLElement>("af-button")].find((b) => b.textContent?.trim() === "Suche löschen")!;
    clear.click();
    await settle(view, 30);
    expect(view.search).toBe("");
    expect(empty(view)).toBeNull();
    expect(tiles(view).length).toBe(all);
  });

  it("the hit count in an album counts the hits, not the album", async () => {
    const { store, view } = await mount("/library/album/album-natur");
    const album = store.album("album-natur")!;
    await search(view, "sylt");
    expect(tiles(view)).toEqual(["Dünen bei Sylt"]);
    expect(album.image_ids.length).toBeGreaterThan(1);
    expect(fact(view)).toBe("1 Treffer für „sylt“");
  });

  it("the hit count in a source view counts the shown hits", async () => {
    const { view } = await mount("/library/source/media_source");
    await search(view, "familie");
    expect(tiles(view).length).toBe(2);
    expect(fact(view)).toBe("2 Treffer für „familie“");
  });

  it("sorts by best match while searching and keeps a sort the user picked", async () => {
    const { view } = await mount();
    expect(sortLabel(view)).toBe("Neueste zuerst");
    await search(view, "see");
    expect(sortLabel(view)).toBe("Beste Treffer");
    (view as unknown as { onPick: (id: string) => void }).onPick("sort:oldest");
    await settle(view, 5);
    expect(sortLabel(view)).toBe("Älteste zuerst");
    await search(view, "");
    expect(sortLabel(view)).toBe("Älteste zuerst");
  });
});

describe("relevance order", () => {
  const image = (id: string, title: string | null, day: number, album = ""): ImageEntry =>
    ({ id, title, created_at: new Date(Date.UTC(2026, 2, day)).toISOString(), albums: album ? [album] : [], tags: [] }) as unknown as ImageEntry;

  it("puts title hits first, newest first within each group", () => {
    const list = [image("album-new", "Hafen", 9, "Meer"), image("title-old", "Meer am Morgen", 1), image("title-new", "Das Meer", 5)];
    expect(sortImages(list, "relevance", [], "meer").map((i) => i.id)).toEqual(["title-new", "title-old", "album-new"]);
    expect(sortImages(list, "newest", [], "meer").map((i) => i.id)).toEqual(["album-new", "title-new", "title-old"]);
  });
});

describe("search results follow changes", () => {
  it("a renamed picture joins a kept search and leaves it again", async () => {
    const store = await started();
    const q = { view: "all" as const, query: "leuchtturm" };
    await store.loadLibrary(q);
    expect(store.library(q)?.images.length).toBe(0);
    const target = (await store.loadLibrary({ view: "all" })).images.find((i) => i.title === "Blaue Stunde")!;
    await store.actions.updateImage(target.id, { title: "Leuchtturm am Abend" });
    await new Promise((r) => setTimeout(r, 30));
    expect(store.library(q)?.images.map((i) => i.title)).toEqual(["Leuchtturm am Abend"]);
    expect(store.library(q)?.total).toBe(1);
    await store.actions.updateImage(target.id, { title: "Blaue Stunde" });
    await new Promise((r) => setTimeout(r, 30));
    expect(store.library(q)?.images).toEqual([]);
  });

  it("keeps one search result, so typing a word again asks the server", async () => {
    const store = await started();
    await store.loadLibrary({ view: "all" });
    await store.loadLibrary({ view: "all", query: "sy" });
    await store.loadLibrary({ view: "all", query: "syl" });
    expect(store.library({ view: "all", query: "sy" })).toBeUndefined();
    expect(store.library({ view: "all", query: "syl" })).toBeDefined();
    expect(store.library({ view: "all" })).toBeDefined();
  });
});
