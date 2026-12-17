// @vitest-environment happy-dom
/** The library list says what it could not load: a failed page stops and offers a retry, a filter or sort loads every page, a link finds an old picture. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { imageEntry } from "../../src/data/fixtures";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { ApiError, type Transport } from "../../src/data/transport";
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
type Payload = { cursor?: string | null; limit?: number; view?: string; image_id?: string };

const NOW = Date.parse("2026-12-01T12:00:00Z");
const PAGE = 60;

/** Newest first: the 60 newest are frame copies, the 20 older ones uploads (panoramas), as in the finding. */
function pictures(): ImageEntry[] {
  return Array.from({ length: 80 }, (_, i) =>
    i < 60 ? imageEntry(i, NOW, { source: "frame_import", width: 3000, height: 4000 }) : imageEntry(i, NOW, { source: "upload", width: 4000, height: 1000 }),
  ).map((i) => ({ ...i, title: i.id }));
}

interface Rig {
  view: View;
  store: Store;
  /** Pages asked for beyond the first, as `[cursor, limit]`. */
  paged: [string, number][];
  gets: string[];
  failPages: { on: boolean };
  getAnswer: { run: (id: string) => Promise<ImageEntry> };
}

async function mount(path: string, { failing = false, page = PAGE }: { failing?: boolean; page?: number } = {}): Promise<Rig> {
  const all = pictures();
  const mock = createMockTransport({ delayScale: 0 });
  const paged: [string, number][] = [];
  const gets: string[] = [];
  const failPages = { on: failing };
  const getAnswer = {
    run: async (id: string): Promise<ImageEntry> => {
      const hit = all.find((i) => i.id === id);
      if (!hit) throw new ApiError("Unknown picture", "not_found");
      return hit;
    },
  };
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: Payload) => {
      if (type === "artframe_studio/library/get") {
        gets.push(payload.image_id!);
        return getAnswer.run(payload.image_id!);
      }
      if (type === "artframe_studio/library/list") {
        if (payload.view && payload.view !== "all") return { images: [], next_cursor: null, total: 0 };
        const start = payload.cursor ? Number(payload.cursor) : 0;
        if (payload.cursor) {
          paged.push([payload.cursor, payload.limit ?? PAGE]);
          if (failPages.on) {
            // a dropped connection answers late: a loop of requests then shows as a count, not as a frozen page
            await new Promise((r) => setTimeout(r, 1));
            throw new ApiError("The connection dropped", "network");
          }
        }
        const end = Math.min(all.length, start + Math.min(payload.limit ?? PAGE, page));
        return { images: all.slice(start, end), next_cursor: end < all.length ? String(end) : null, total: all.length };
      }
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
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
  return { view, store, paged, gets, failPages, getAnswer };
}

async function settle(view: View, rounds = 15): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

const root = (view: View): ShadowRoot => view.shadowRoot!;
const retry = (view: View): HTMLElement | null => root(view).querySelector("af-inline-error");
const headings = (view: View): string => [...root(view).querySelectorAll("af-empty, af-page-header")].map((e) => `${e.getAttribute("headline") ?? ""} ${e.textContent ?? ""}`).join("|");

describe("a page that fails to load", () => {
  it("is not asked for again and again, and a retry row offers another try", async () => {
    // the loaded tiles end near the viewport, so the next page is wanted at once, and the connection drops
    const rig = await mount("/library", { failing: true, page: 12 });
    await settle(rig.view, 30);
    expect(rig.store.library({ view: "all" })!.images).toHaveLength(12);
    const asked = rig.paged.length;
    expect(asked).toBeGreaterThanOrEqual(1);
    expect(asked, "no endless loop after a failed page").toBeLessThanOrEqual(2);
    expect(retry(rig.view), "a retry row").not.toBeNull();
    expect(retry(rig.view)!.getAttribute("headline")).toBe("Weitere Bilder ließen sich nicht laden");
    // retrying asks once and the list goes on when the page arrives
    rig.failPages.on = false;
    retry(rig.view)!.dispatchEvent(new CustomEvent("af-retry"));
    await settle(rig.view, 30);
    expect(rig.store.library({ view: "all" })!.images.length).toBeGreaterThan(12);
    expect(retry(rig.view)).toBeNull();
  });
});

describe("a source, a format or a sort that works on every page", () => {
  it("finds the uploads behind 60 frame copies instead of saying nothing was uploaded", async () => {
    const rig = await mount("/library/source/upload");
    await settle(rig.view, 30);
    expect(rig.paged, "the rest of the library was asked for").toEqual([["60", 200]]);
    expect(rig.view.shadowRoot!.querySelector("af-empty")).toBeNull();
    expect(root(rig.view).querySelector("lib-grid")!.getAttribute("has-more")).toBeNull();
    expect((root(rig.view).querySelector("lib-grid") as unknown as { items: unknown[] }).items).toHaveLength(20);
  });

  it("shows loading, not the empty state, while no loaded picture matches yet", async () => {
    const rig = await mount("/library/source/upload");
    const first = await rig.store.loadLibrary({ view: "all" });
    expect(first.done).toBe(false);
    await settle(rig.view, 1);
    // the first page holds no upload: the page is still loading
    expect(root(rig.view).querySelector("af-empty")).toBeNull();
  });

  it("counts the panoramas of the whole library", async () => {
    const rig = await mount("/library");
    await settle(rig.view);
    const view = rig.view as unknown as { format: string };
    view.format = "pano";
    await settle(rig.view, 30);
    expect(rig.paged).toEqual([["60", 200]]);
    expect((root(rig.view).querySelector("lib-grid") as unknown as { items: unknown[] }).items).toHaveLength(20);
    expect(headings(rig.view)).not.toContain("0 Panoramen");
  });

  it("loads every page for oldest first, so no page lands above what the person looks at", async () => {
    const rig = await mount("/library");
    await settle(rig.view);
    (rig.view as unknown as { sort: string }).sort = "oldest";
    await settle(rig.view, 30);
    expect(rig.paged).toEqual([["60", 200]]);
    const items = (root(rig.view).querySelector("lib-grid") as unknown as { items: { key: string }[] }).items;
    expect(items).toHaveLength(80);
    expect(items[0]!.key).toBe("img-0080");
  });

  it("stops at an error and offers a retry instead of loading on", async () => {
    const rig = await mount("/library/source/upload", { failing: true });
    await settle(rig.view, 30);
    expect(rig.paged.length).toBeLessThanOrEqual(2);
    // the loaded 60 hold no upload, so the list itself is the error
    expect(retry(rig.view)).not.toBeNull();
    expect(root(rig.view).querySelector("af-empty")).toBeNull();
  });
});

describe("a direct link to a picture", () => {
  it("opens a picture beyond the first page by asking for it", async () => {
    const rig = await mount("/library/image/img-0071");
    await settle(rig.view, 20);
    expect(rig.gets).toEqual(["img-0071"]);
    expect(root(rig.view).querySelector("lib-viewer")).not.toBeNull();
    expect(headings(rig.view)).not.toContain("Bild nicht gefunden");
  });

  it("says nothing is missing while the answer is on its way", async () => {
    const answer: { resolve?: (i: ImageEntry) => void } = {};
    const rig = await mount("/library/image/img-0071");
    rig.getAnswer.run = () => new Promise((ok) => (answer.resolve = ok));
    rig.view.route = parseRoute("/library/image/img-0072");
    await settle(rig.view, 20);
    expect(headings(rig.view)).not.toContain("Bild nicht gefunden");
    expect(root(rig.view).querySelector("af-progress-line")).not.toBeNull();
    answer.resolve?.(pictures()[71]!);
    await settle(rig.view, 20);
    expect(root(rig.view).querySelector("lib-viewer")).not.toBeNull();
  });

  it("says deleted only when the library answers not found", async () => {
    const rig = await mount("/library/image/img-9999");
    await settle(rig.view, 20);
    expect(rig.gets).toEqual(["img-9999"]);
    expect(headings(rig.view)).toContain("Bild nicht gefunden");
  });

  it("offers a retry when the library cannot answer, and does not call the picture deleted", async () => {
    const rig = await mount("/library/image/img-0071");
    rig.getAnswer.run = async () => {
      throw new ApiError("The connection dropped", "network");
    };
    rig.view.route = parseRoute("/library/image/img-0073");
    await settle(rig.view, 20);
    expect(headings(rig.view)).not.toContain("Bild nicht gefunden");
    expect(rig.gets.filter((id) => id === "img-0073")).toHaveLength(1);
    expect(retry(rig.view)).not.toBeNull();
    rig.getAnswer.run = async (id) => pictures().find((i) => i.id === id)!;
    retry(rig.view)!.dispatchEvent(new CustomEvent("af-retry"));
    await settle(rig.view, 20);
    expect(root(rig.view).querySelector("lib-viewer")).not.toBeNull();
  });
});
