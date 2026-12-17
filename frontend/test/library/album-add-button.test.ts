// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../../src/i18n";
import { mountLibrary, settle } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const header = (view: HTMLElement) => view.shadowRoot!.querySelector("af-page-header")!;
const text = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();

describe("the add button in the header of a filled album", () => {
  it("admin: one button with a menu of upload, library and media, in place of the import button", async () => {
    const { view } = await mountLibrary("/library/album/album-natur");
    const menu = header(view).querySelector<HTMLElement & { items: { id: string; label: string }[] }>("af-menu[data-action=add]")!;
    expect(text(menu.querySelector("af-button")!)).toBe("Bilder hinzufügen");
    expect(menu.items.map((i) => [i.id, i.label])).toEqual([
      ["upload", "Hochladen"],
      ["library", "Aus der Bibliothek"],
      ["media", "Aus Medien importieren"],
    ]);
    // the separate import button is gone: its entry sits in the menu
    expect([...header(view).querySelectorAll("af-button")].map((b) => b.getAttribute("icon"))).toEqual(["plus"]);
  });

  it("admin: each entry does its own thing", async () => {
    const { view, routes } = await mountLibrary("/library/album/album-natur");
    const input = view.shadowRoot!.querySelector<HTMLInputElement>("input.files")!;
    let picked = 0;
    input.click = () => void (picked += 1);
    const choose = (id: string) =>
      header(view)
        .querySelector("af-menu[data-action=add]")!
        .dispatchEvent(new CustomEvent("af-select", { detail: { id } }));
    choose("upload");
    expect(picked).toBe(1);
    choose("media");
    await settle(view, 3);
    expect((view as unknown as { importOpen: boolean }).importOpen).toBe(true);
    choose("library");
    expect(routes.at(-1)).toBe("/library");
  });

  it("member: the library entry only, as the button itself", async () => {
    const { view, routes } = await mountLibrary("/library/album/album-natur", { admin: false });
    expect(header(view).querySelector("af-menu")).toBeNull();
    const button = header(view).querySelector<HTMLElement>("af-button[data-action=add]")!;
    expect(text(button)).toBe("Bilder hinzufügen");
    expect([...header(view).querySelectorAll("af-button")]).toHaveLength(1);
    button.click();
    expect(routes.at(-1)).toBe("/library");
  });

  it("the other pages keep the import button and get no add button", async () => {
    const { view } = await mountLibrary("/library");
    expect(header(view).querySelector("[data-action=add]")).toBeNull();
    expect([...header(view).querySelectorAll("af-button")].map((b) => b.getAttribute("icon"))).toEqual(["media"]);
  });
});
