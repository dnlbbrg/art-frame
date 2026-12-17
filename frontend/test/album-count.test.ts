// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import "../src/views/library/lib-rail";

/* Pictures were added to an open album and its count in the rail stayed where it was. */
const started = async () => {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const album = await store.actions.createAlbum("Urlaub");
  return { store, album, count: () => store.state.albums.find((a) => a.id === album.id)?.image_ids.length };
};

describe("the count of an album", () => {
  it("follows an upload into it", async () => {
    const { store, album, count } = await started();
    await store.actions.upload(new File(["x"], "See.png", { type: "image/png" }), { albumId: album.id });
    expect(count()).toBe(1);
  });

  it("follows an import from the media browser and reaches the rail", async () => {
    const { store, album, count } = await started();
    await store.actions.importMedia("media-source://media/See.png", album.id);
    expect(count()).toBe(1);
    const rail = document.createElement("lib-rail") as HTMLElement & { albums: unknown; updateComplete: Promise<unknown> };
    rail.albums = store.state.albums.filter((a) => a.id === album.id);
    document.body.append(rail);
    await rail.updateComplete;
    expect([...rail.shadowRoot!.querySelectorAll(".count")].map((n) => n.textContent)).toContain("1");
    rail.remove();
  });
});
