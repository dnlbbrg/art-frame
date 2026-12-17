// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { parseRoute } from "../../src/nav";
import { mountLibrary, picture, settle, toasts, type Rig } from "../support/library-rig";
import "../../src/views/library/strings";
import "../../src/views/library/tidy-strings";

beforeAll(async () => {
  const { setLanguage } = await import("../../src/i18n");
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const notices = (rig: Rig): ShadowRoot => (rig.view.shadowRoot!.querySelector(".main:not([inert]) lib-tidy-notices") as HTMLElement).shadowRoot!;
const nearRow = (rig: Rig): HTMLElement | null => notices(rig).querySelector("af-notice[data-notice=near]");
const compare = (rig: Rig): HTMLElement => notices(rig).querySelector("lib-compare-layer") as HTMLElement;
const button = (root: ParentNode, action: string): HTMLElement | null => root.querySelector(`af-button[data-action=${action}]`);

async function uploadNear(path: string, names = ["near-sunset.png"]) {
  const rig = await mountLibrary(path);
  const first = rig.store.library({ view: "all" })!.images.find((i) => !i.trashed_at)!;
  rig.view.addFiles(names.map((n, i) => picture(n, i + 1)));
  await settle(rig.view, 25);
  return { ...rig, first };
}

describe("a new picture that looks like one in the library", () => {
  it("is named in a notice above the grid after the upload", async () => {
    const rig = await uploadNear("/library");
    expect(nearRow(rig)!.getAttribute("text")).toBe(`„near-sunset“ sieht aus wie „${rig.first.title}“ aus der Bibliothek.`);
    expect(nearRow(rig)!.querySelector("af-button")!.textContent).toBe("Vergleichen");
  });

  it("shows the picture it looks like, so the compare sheet holds two versions of one picture", async () => {
    const rig = await uploadNear("/library");
    const upload = rig.store.library({ view: "all" })!.images.find((i) => i.title === "near-sunset")!;
    expect(upload.thumb_url).toBe(rig.first.thumb_url);
  });

  it("counts several of them", async () => {
    const rig = await uploadNear("/library", ["near-a.png", "near-b.png"]);
    expect(nearRow(rig)!.getAttribute("text")).toBe("2 neue Bilder sehen aus wie Bilder aus der Bibliothek.");
  });

  it("is not announced for an ordinary new picture", async () => {
    const rig = await uploadNear("/library", ["plain.png"]);
    expect(nearRow(rig)).toBeNull();
  });

  it("also shows in the album the run started in", async () => {
    const rig = await uploadNear("/library/album/album-natur");
    expect(nearRow(rig)).not.toBeNull();
  });

  it("goes away when the person leaves the page", async () => {
    const rig = await uploadNear("/library");
    rig.view.route = parseRoute("/library/trash");
    await settle(rig.view, 4);
    expect(nearRow(rig)).toBeNull();
  });

  it("opens the compare sheet with the pair and both actions", async () => {
    const rig = await uploadNear("/library");
    nearRow(rig)!.querySelector("af-button")!.click();
    await settle(rig.view, 3);
    const root = compare(rig).shadowRoot!;
    expect(compare(rig).hasAttribute("open")).toBe(true);
    expect(root.querySelector(".lead")!.textContent).toBe("Sind das dieselben Bilder? Beim Zusammenführen bleibt die bessere Fassung. Sie bekommt die Alben der anderen.");
    expect(root.querySelectorAll("[role=group]")).toHaveLength(1);
    expect([button(root, "merge")!.textContent, button(root, "keep-both")!.textContent]).toEqual(["Zusammenführen", "Beide behalten"]);
  });

  it("merges: the sheet closes, a toast names the copy in the trash and undo brings it back", async () => {
    const rig = await uploadNear("/library");
    nearRow(rig)!.querySelector("af-button")!.click();
    await settle(rig.view, 3);
    button(compare(rig).shadowRoot!, "merge")!.click();
    await settle(rig.view, 6);
    const trashed = rig.store.library({ view: "all" })!.images.filter((i) => i.trashed_at);
    expect(trashed).toHaveLength(0);
    const toast = rig.store.state.toasts.at(-1)!;
    expect(toast.text).toMatch(/^Zusammengeführt\. „.+“ liegt im Papierkorb\.$/);
    expect(toast.action!.label).toBe("Rückgängig");
    expect(nearRow(rig)).toBeNull();
    expect(compare(rig).hasAttribute("open")).toBe(false);
    toast.action!.run();
    await settle(rig.view, 4);
    expect(toasts(rig.store).at(-1)).toBe(toast.text);
  });

  it("keeps both: the pair is remembered apart and leaves the list", async () => {
    const rig = await uploadNear("/library");
    const calls: string[][] = [];
    const keepApart = rig.store.actions.keepApart;
    rig.store.actions.keepApart = (a, b) => (calls.push([a, b]), keepApart(a, b));
    nearRow(rig)!.querySelector("af-button")!.click();
    await settle(rig.view, 3);
    button(compare(rig).shadowRoot!, "keep-both")!.click();
    await settle(rig.view, 4);
    expect(calls).toEqual([[expect.stringMatching(/^img-up/), rig.first.id]]);
    expect(nearRow(rig)).toBeNull();
    expect(compare(rig).hasAttribute("open")).toBe(false);
  });

  it("keeps one pair of two after the other was decided", async () => {
    const rig = await uploadNear("/library", ["near-a.png", "near-b.png"]);
    nearRow(rig)!.querySelector("af-button")!.click();
    await settle(rig.view, 3);
    button(compare(rig).shadowRoot!, "keep-both")!.click();
    await settle(rig.view, 4);
    expect(nearRow(rig)!.getAttribute("text")).toMatch(/^„near-b“ sieht aus wie /);
    expect(compare(rig).hasAttribute("open")).toBe(true);
  });
});
