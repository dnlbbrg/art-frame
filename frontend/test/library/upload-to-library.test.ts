// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import type { JobContext } from "../../src/views/library/uploads";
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

type Upload = (file: File, ctx: JobContext) => Promise<ImageEntry>;
type View = HTMLElement & {
  route: unknown;
  updateComplete: Promise<boolean>;
  queue: { options: { upload: Upload } };
  addFiles: (files: File[]) => void;
};

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

describe("an upload into an album that no longer exists", () => {
  it("offers no retry, sends the file on without the album and says only where it went", async () => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    const view = document.createElement("af-view-library") as unknown as View;
    view.route = parseRoute("/library/album/album-urlaub");
    host.append(view);
    document.body.append(host);
    await settle(view);

    const albums: (string | null)[] = [];
    const image = {
      id: "new",
      title: "Sommer",
      created_at: new Date().toISOString(),
      albums: [],
    } as unknown as ImageEntry;
    // An older failure that stays in the list must not turn the later success into a failed summary.
    view.queue.options.upload = async () => {
      throw Object.assign(new Error("x"), { code: "no_file" });
    };
    view.addFiles([new File(["x"], "Leer.png", { type: "image/png" })]);
    await settle(view);
    view.queue.options.upload = async (_file, ctx) => {
      albums.push(ctx.albumId);
      if (ctx.albumId)
        throw Object.assign(new Error("x"), { code: "unknown_album" });
      return image;
    };
    view.addFiles([new File(["x"], "Sommer.png", { type: "image/png" })]);
    await settle(view);

    const grid = view.shadowRoot!.querySelector("lib-grid")!;
    const buttons = () => [
      ...grid.shadowRoot!.querySelectorAll<HTMLElement>(".fail af-button"),
    ];
    expect(grid.shadowRoot!.querySelector(".fail .msg")!.textContent).toBe(
      "Album gelöscht",
    );
    // the file without a body is final: the notice above the grid names it, it has no tile
    expect(buttons().map((b) => b.textContent?.trim())).toEqual([
      "Ohne Album",
      "Entfernen",
    ]);

    const before = store.state.toasts.length;
    buttons()[0]!.click();
    await settle(view);
    expect(albums).toEqual(["album-urlaub", null]);
    expect(buttons()).toEqual([]);
    expect(
      store.state.toasts.slice(before).map((t) => [t.text, t.tone]),
    ).toEqual([["„Sommer“ ist jetzt in der Bibliothek", "green"]]);
  });
});

describe("the summary toast after a run of uploads", () => {
  async function mount(): Promise<{ store: Store; view: View }> {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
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
  const png = (name: string) => new File(["x"], `${name}.png`, { type: "image/png" });
  const fresh = (id: string) =>
    ({ id, title: id, created_at: new Date().toISOString(), albums: [] }) as unknown as ImageEntry;

  it.each([
    ["counts every finished upload", ["a", "b"], [["2 Bilder hochgeladen", "green"]]],
    ["counts finished and failed uploads of the run", ["a", "bad", "c"], []],
    ["names a single failure", ["bad"], []],
    ["stays quiet for a single upload", ["a"], []],
  ])("%s", async (_name, names, toasts) => {
    const { store, view } = await mount();
    view.queue.options.upload = async (file) => {
      if (file.name.startsWith("bad")) throw Object.assign(new Error("x"), { code: "invalid_image" });
      return fresh(file.name);
    };
    const before = store.state.toasts.length;
    view.addFiles(names.map(png));
    await settle(view);
    expect(store.state.toasts.slice(before).map((t) => [t.text, t.tone])).toEqual(toasts);
    // a rejection is named in the notice above the grid, not in a toast
    expect(!!view.shadowRoot!.querySelector("af-notice[rule]")).toBe(names.some((n) => n.startsWith("bad")));
  });
});
