// A picture counts as hidden by a search exactly when the list would not show it: the same words in the same fields.
import { describe, expect, it } from "vitest";
import type { Album, FrameEntry, ImageEntry } from "../../src/api/contract";
import { createMockTransport } from "../../src/data/mock";
import { Store } from "../../src/data/store";
import { hiddenByFilter } from "../../src/views/library/album-upload";

const albums = [{ id: "a1", name: "Urlaub am Meer" }] as unknown as Album[];
const frames = [{ info: { device_id: "f1", name: "Büro" } }] as unknown as FrameEntry[];
const picture = (patch: Partial<ImageEntry>): ImageEntry =>
  ({ id: "p", title: "Strandtag", description: "", tags: [], albums: [], origins: [], credit: null, width: 3000, height: 4000, ...patch }) as unknown as ImageEntry;
const hidden = (image: ImageEntry, q: string): boolean => hiddenByFilter(image, q, "all", albums, frames);

describe("hidden by a search", () => {
  it("is not hidden when the title has every word", () => {
    expect(hidden(picture({}), "strand")).toBe(false);
    expect(hidden(picture({}), "STRANDTAG")).toBe(false);
  });

  it("is not hidden when the words are in the album name, the tags, the description or the frame names", () => {
    expect(hidden(picture({ albums: ["a1"] }), "urlaub")).toBe(false);
    expect(hidden(picture({ albums: ["a1"] }), "strand meer")).toBe(false);
    expect(hidden(picture({ tags: ["Sonnenuntergang"] }), "sonnen")).toBe(false);
    expect(hidden(picture({ description: "Abends am Hafen" }), "hafen")).toBe(false);
    expect(hidden(picture({ origins: [{ device_id: "f1" }] as never }), "buro")).toBe(false);
  });

  it("is hidden when a word is nowhere, also when the others are", () => {
    expect(hidden(picture({}), "gibtesnicht")).toBe(true);
    expect(hidden(picture({ albums: ["a1"] }), "strand gibtesnicht")).toBe(true);
    expect(hidden(picture({ albums: [] }), "urlaub")).toBe(true);
  });

  it("reads an untitled picture by the words the panel shows for it", () => {
    expect(hidden(picture({ title: null }), "ohne titel")).toBe(false);
  });

  it("is hidden by a format that does not fit, with or without a search", () => {
    expect(hiddenByFilter(picture({}), "", "landscape", albums, frames)).toBe(true);
    expect(hiddenByFilter(picture({}), "", "portrait", albums, frames)).toBe(false);
    expect(hiddenByFilter(picture({}), "strand", "landscape", albums, frames)).toBe(true);
  });

  it("agrees with the list's own search for every word and picture of the demo library", async () => {
    const mock = createMockTransport({ delayScale: 0 });
    const store = new Store();
    await store.start(mock);
    const all = (await mock.call("artframe_studio/library/list", { limit: 500 })).images;
    const { albums: demoAlbums, frames: demoFrames } = store.state;
    const queries = new Set<string>(["natur", "reisen", "foto", "sonne", "bild"]);
    for (const image of all) for (const word of (image.title ?? "").split(/\s+/).slice(0, 2)) queries.add(word.toLowerCase());
    for (const image of all) for (const a of demoAlbums) if (image.albums.includes(a.id)) queries.add(a.name.toLowerCase());
    for (const q of queries) {
      const shown = new Set((await mock.call("artframe_studio/library/list", { limit: 500, query: q })).images.map((i) => i.id));
      for (const image of all) expect(hiddenByFilter(image, q, "all", demoAlbums, demoFrames), `${q} / ${image.id}`).toBe(!shown.has(image.id));
    }
  });
});
