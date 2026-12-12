import { describe, expect, it } from "vitest";
import { createMockTransport } from "../../src/data/mock";
import { Store } from "../../src/data/store";
import { trashDaysLeft } from "../../src/views/library/logic";

async function readyStore(): Promise<Store> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  await store.loadLibrary({ view: "all" });
  await store.loadLibrary({ view: "trash" });
  return store;
}

const ids = (store: Store, view: "all" | "trash"): string[] => (store.library({ view }) ?? { images: [] }).images.map((i) => i.id);

describe("trash and restore", () => {
  it("moves an image out of the library into the trash and back", async () => {
    const store = await readyStore();
    const target = store.library({ view: "all" })!.images.find((i) => !i.protected)!;

    await store.actions.trashImages([target.id]);
    expect(ids(store, "all")).not.toContain(target.id);
    await store.loadLibrary({ view: "trash" });
    expect(ids(store, "trash")).toContain(target.id);
    const trashed = store.library({ view: "trash" })!.images.find((i) => i.id === target.id)!;
    expect(trashed.trashed_at).not.toBeNull();

    await store.actions.restoreImages([target.id]);
    expect(ids(store, "trash")).not.toContain(target.id);
    await store.loadLibrary({ view: "all" });
    expect(ids(store, "all")).toContain(target.id);
  });

  it("leaves protected images in the library", async () => {
    const store = await readyStore();
    const protectedImage = store.library({ view: "all" })!.images.find((i) => i.protected);
    if (!protectedImage) return;
    await store.actions.trashImages([protectedImage.id]);
    await store.loadLibrary({ view: "trash" });
    expect(ids(store, "trash")).not.toContain(protectedImage.id);
  });

  it("empties the trash for good", async () => {
    const store = await readyStore();
    const target = store.library({ view: "all" })!.images.find((i) => !i.protected)!;
    await store.actions.trashImages([target.id]);
    await store.loadLibrary({ view: "trash" });
    await store.actions.purgeImages("all");
    await store.loadLibrary({ view: "trash" });
    expect(ids(store, "trash")).toEqual([]);
    await store.loadLibrary({ view: "all" });
    expect(ids(store, "all")).not.toContain(target.id);
  });

  it("counts the days an image has left in the trash", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(trashDaysLeft("2026-12-10T11:00:00Z", now)).toBe(30);
    expect(trashDaysLeft(null, now)).toBeGreaterThanOrEqual(0);
  });
});
