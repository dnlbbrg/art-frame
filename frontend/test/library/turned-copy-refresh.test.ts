// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { createMockTransport } from "../../src/data/mock";
import { Store } from "../../src/data/store";

describe("a frame copy turned upright on the server", () => {
  it("replaces the thumbnail, the display URL and the shape in every cached list", async () => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    await store.loadLibrary({ view: "all" });
    await store.loadLibrary({ view: "imports" });
    const before = store.library({ view: "imports" })!.images[0]!;
    // the server's "upsert" carries the entry again, freshly signed, with the turned picture's size
    const turned = { ...before, width: before.height, height: before.width, thumb_url: `${before.thumb_url}&turned`, image_url: `${before.image_url}&turned` } as ImageEntry;
    store.applyEvent({ type: "library", change: "upsert", images: [turned] });
    for (const view of ["all", "imports"] as const) {
      const row = store.library({ view })?.images.find((i) => i.id === before.id);
      if (!row) continue;
      expect([row.thumb_url, row.image_url, row.width, row.height]).toEqual([turned.thumb_url, turned.image_url, turned.width, turned.height]);
    }
    expect(store.image(before.id)?.thumb_url).toBe(turned.thumb_url);
  });
});
