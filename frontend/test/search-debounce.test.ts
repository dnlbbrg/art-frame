// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CommandName, ImageEntry } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { SEARCH_REFRESH_MS, Store } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";

afterEach(() => {
  vi.useRealTimers();
  setLanguage("de");
});

/** A store on the mock backend that counts the library list requests of one search. */
async function started(): Promise<{ store: Store; searchLoads: () => number }> {
  setLanguage("de");
  const mock = createMockTransport({ delayScale: 0, fixture: "default" });
  let loads = 0;
  const transport: Transport = {
    ...mock,
    call: ((type: CommandName, payload: { query?: string }) => {
      if (type === "artframe_studio/library/list" && payload?.query) loads += 1;
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  return { store, searchLoads: () => loads };
}

describe("kept searches reload once per burst of live changes (F4)", () => {
  it("five live upserts lead to one reload, SEARCH_REFRESH_MS after the last one", async () => {
    const { store, searchLoads } = await started();
    const all = await store.loadLibrary({ view: "all" });
    const q = { view: "all" as const, query: "stunde" };
    await store.loadLibrary(q);
    expect(store.library(q)?.images.length).toBeGreaterThan(0);
    const before = searchLoads();
    const images = all.images.slice(0, 5) as ImageEntry[];
    expect(images).toHaveLength(5);

    vi.useFakeTimers();
    for (const image of images) {
      store.applyEvent({ type: "library", change: "upsert", images: [{ ...image, title: `${image.title} neu` }] });
      vi.advanceTimersByTime(100);
    }
    // the last upsert came 100 ms ago: the trailing reload is still waiting
    expect(searchLoads()).toBe(before);
    vi.advanceTimersByTime(SEARCH_REFRESH_MS - 101);
    expect(searchLoads()).toBe(before);
    vi.advanceTimersByTime(1);
    expect(searchLoads()).toBe(before + 1);
    vi.advanceTimersByTime(SEARCH_REFRESH_MS * 4);
    expect(searchLoads()).toBe(before + 1);
    store.stop();
  });

  it("stop() drops a pending reload", async () => {
    const { store, searchLoads } = await started();
    const all = await store.loadLibrary({ view: "all" });
    await store.loadLibrary({ view: "all", query: "stunde" });
    const before = searchLoads();
    vi.useFakeTimers();
    store.applyEvent({ type: "library", change: "upsert", images: [all.images[0]!] });
    store.stop();
    vi.advanceTimersByTime(SEARCH_REFRESH_MS * 2);
    expect(searchLoads()).toBe(before);
  });
});
