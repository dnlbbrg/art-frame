// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import { mountLibrary, picture, settle, toasts, type LibraryView } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const done = (name: string, albums: string[] = []): ImageEntry => ({ id: name, title: name, created_at: new Date().toISOString(), albums, width: 3000, height: 4000 }) as unknown as ImageEntry;

describe("the notice of a finished upload into an album", () => {
  it("admin: counts the pictures and names the album", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    const before = toasts(store).length;
    view.addFiles([picture("a.png"), picture("b.png", 2), picture("c.png", 3)]);
    await settle(view, 25);
    expect(toasts(store).slice(before)).toEqual(["3 Bilder zu „Natur“ hinzugefügt"]);
  });

  it("member: nothing is uploaded, so nothing is said", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur", { admin: false });
    const before = toasts(store).length;
    view.addFiles([picture("a.png")]);
    await settle(view, 5);
    expect([view.jobs.length, toasts(store).length - before]).toEqual([0, 0]);
  });

  it("says one picture in the singular", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    view.addFiles([picture("only.png")]);
    await settle(view, 25);
    expect(toasts(store).at(-1)).toBe("1 Bild zu „Natur“ hinzugefügt");
  });

  it("counts for the album the run started in, also after the user left it", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    const waiting: (() => void)[] = [];
    view.queue.options.upload = (file, ctx) => new Promise((ok) => waiting.push(() => ok(done(file.name, ctx.albumId ? [ctx.albumId] : []))));
    view.addFiles([picture("a.png"), picture("b.png", 2)]);
    await settle(view, 2);
    view.route = (await import("../../src/nav")).parseRoute("/library/album/album-reisen");
    await settle(view, 2);
    for (const finish of waiting) finish();
    await settle(view, 3);
    expect(toasts(store).at(-1)).toBe("2 Bilder zu „Natur“ hinzugefügt");
  });

  it("counts files that went to different albums for each album", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    view.queue.options.upload = async (file, ctx) => done(file.name, ctx.albumId ? [ctx.albumId] : []);
    view.addFiles([picture("a.png")]);
    view.addFiles([picture("b.png", 2)], "album-reisen");
    await settle(view, 3);
    expect(toasts(store).slice(-2).sort()).toEqual(["1 Bild zu „Natur“ hinzugefügt", "1 Bild zu „Reisen“ hinzugefügt"]);
  });

  it("keeps the plain summary for uploads into the library", async () => {
    const { view, store } = await mountLibrary("/library");
    view.addFiles([picture("a.png"), picture("b.png", 2)]);
    await settle(view, 25);
    expect(toasts(store).at(-1)).toBe("2 Bilder hochgeladen");
  });
});

describe("a picture the library held already", () => {
  async function twice(path: string, second: string | null) {
    const rig = await mountLibrary(path);
    rig.view.addFiles([picture("known.png", 5)]);
    await settle(rig.view, 25);
    const before = toasts(rig.store).length;
    rig.view.addFiles([picture("known.png", 5)], second);
    await settle(rig.view, 25);
    return { ...rig, added: toasts(rig.store).slice(before) };
  }

  it("joins the album without a second copy and says it was in the library", async () => {
    const { added, store } = await twice("/library/album/album-natur", "album-reisen");
    expect(added).toEqual(["„known“ war schon in der Bibliothek und ist jetzt in „Reisen“"]);
    expect([...store.library({ view: "all" })!.images].filter((i) => i.title === "known")).toHaveLength(1);
    const id = store.library({ view: "all" })!.images.find((i) => i.title === "known")!.id;
    expect([store.album("album-natur")!.image_ids, store.album("album-reisen")!.image_ids].map((ids) => ids.includes(id))).toEqual([true, true]);
  });

  it("says it is in this album already", async () => {
    const { added } = await twice("/library/album/album-natur", "album-natur");
    expect(added).toEqual(["„known“ ist schon in „Natur“"]);
  });

  it("keeps the library's own words outside an album", async () => {
    const { added } = await twice("/library", null);
    expect(added).toEqual(["„known“ ist schon in der Bibliothek"]);
  });
});

describe("a picture that lay in the trash", () => {
  async function trashedThenUploaded(path: string, second: string | null) {
    const rig = await mountLibrary(path);
    rig.view.addFiles([picture("back.png", 7)]);
    await settle(rig.view, 25);
    const id = rig.store.library({ view: "all" })!.images.find((i) => i.title === "back")!.id;
    await rig.store.actions.trashImages([id]);
    const before = toasts(rig.store).length;
    rig.view.addFiles([picture("back.png", 7)], second);
    await settle(rig.view, 25);
    return { ...rig, id, added: toasts(rig.store).slice(before) };
  }

  it("says it is back in the album it was uploaded to", async () => {
    const { added, store, id } = await trashedThenUploaded("/library/album/album-natur", "album-natur");
    expect(added).toEqual(["„back“ lag im Papierkorb und ist jetzt in „Natur“"]);
    expect(store.album("album-natur")!.image_ids.filter((i) => i === id)).toHaveLength(1);
  });

  it("says it is back in the library when no album was asked for", async () => {
    const { added } = await trashedThenUploaded("/library", null);
    expect(added).toEqual(["„back“ lag im Papierkorb und ist wieder in der Bibliothek"]);
  });

  it("never says a plain new picture was there already", async () => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    const before = toasts(store).length;
    view.addFiles([picture("brand-new.png", 9)]);
    await settle(view, 25);
    expect(
      toasts(store)
        .slice(before)
        .filter((text) => /schon|lag im Papierkorb/.test(text)),
    ).toEqual([]);
  });
});

describe("a search or format filter while uploading into an album", () => {
  const upload = async (setup: (view: LibraryView) => void) => {
    const { view, store } = await mountLibrary("/library/album/album-natur");
    setup(view);
    view.addFiles([picture("fresh.png")]);
    await settle(view, 25);
    return { view, toast: store.state.toasts.at(-1)! };
  };

  it("offers to clear a format filter that hides the new pictures", async () => {
    const { view, toast } = await upload((v) => (v.format = "landscape"));
    expect(toast.text).toBe("1 Bild zu „Natur“ hinzugefügt");
    expect(toast.action!.label).toBe("Filter aufheben");
    toast.action!.run();
    expect(view.format).toBe("all");
  });

  it("offers to clear a search that hides them", async () => {
    const { view, toast } = await upload((v) => (v.q = "gibtesnicht"));
    expect(toast.action!.label).toBe("Filter aufheben");
    toast.action!.run();
    await settle(view, 25); // the search clears after its typing delay
    expect(view.q).toBe("");
  });

  it("offers nothing for a search the album's name satisfies, as the list shows them then", async () => {
    // the title "fresh" has no "natur", but the search reads the album names too
    const { toast } = await upload((v) => (v.q = "natur"));
    expect(toast.text).toBe("1 Bild zu „Natur“ hinzugefügt");
    expect(toast.action).toBeUndefined();
  });

  it("offers nothing when the filter shows them", async () => {
    const { toast } = await upload((v) => (v.format = "portrait"));
    expect(toast.action).toBeUndefined();
  });
});

describe("uploads started where no album is open", () => {
  it.each(["/library/trash", "/library/imports"])("%s: the files go to the library, which shows progress and result", async (path) => {
    const { view, routes } = await mountLibrary(path);
    let finish!: () => void;
    view.queue.options.upload = (file) => new Promise((ok) => (finish = () => ok(done(file.name))));
    view.addFiles([picture("a.png"), new File(["x"], "Rechnung.pdf", { type: "application/pdf" })]);
    expect(routes.at(-1)).toBe("/library");
    view.route = (await import("../../src/nav")).parseRoute("/library");
    await settle(view, 3);
    const grid = view.shadowRoot!.querySelector(".main:not([inert]) lib-grid") as unknown as { items: { kind: string }[] };
    expect(grid.items.some((i) => i.kind === "job")).toBe(true);
    finish();
    await settle(view, 3);
    expect(view.shadowRoot!.querySelector("af-notice[rule]")!.getAttribute("text")).toBe("1 von 2\u00a0Dateien nicht hochgeladen");
  });
});
