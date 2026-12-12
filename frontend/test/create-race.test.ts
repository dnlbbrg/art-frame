import { describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import type { Transport } from "../src/data/transport";

/* The server pushes the new list before it answers the create call: the panel showed a new
   wall twice ("Büro", "Büro"). A created item must be in the list exactly once either way. */
function eventFirst(store: () => Store): Transport {
  const mock = createMockTransport({ delayScale: 0, fixture: "default" });
  return {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      const res = await mock.call(type as never, payload as never);
      const s = store();
      if (type === "artframe_studio/place/create") s.applyEvent({ type: "places", places: [...s.state.places, res] } as never);
      if (type === "artframe_studio/album/create") s.applyEvent({ type: "albums", albums: [...s.state.albums, res] } as never);
      return res;
    }) as Transport["call"],
    subscribe: mock.subscribe,
  };
}

describe("create while the live event wins the race", () => {
  it("a new place appears once", async () => {
    const store = new Store();
    await store.start(eventFirst(() => store));
    const place = await store.actions.createPlace("Büro", store.state.backgrounds[0]?.id ?? "wand-akustik");
    expect(store.state.places.filter((p) => p.id === place.id)).toHaveLength(1);
  });

  it("a new album appears once", async () => {
    const store = new Store();
    await store.start(eventFirst(() => store));
    const album = await store.actions.createAlbum("Urlaub");
    expect(store.state.albums.filter((a) => a.id === album.id)).toHaveLength(1);
  });
});
