// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Album } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import type { LibRail } from "../../src/views/library/lib-rail";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/lib-rail");
});
afterEach(() => document.body.replaceChildren());

const album = { id: "a1", name: "Reise", image_ids: ["i1"] } as unknown as Album;

async function mount(): Promise<LibRail> {
  const rail = document.createElement("lib-rail") as LibRail;
  rail.albums = [album];
  rail.admin = true;
  rail.current = "album:a1";
  document.body.append(rail);
  await rail.updateComplete;
  return rail;
}

const field = (rail: LibRail): HTMLElement & { value: string } => rail.shadowRoot!.querySelector("af-field.edit") as never;
const events = (rail: LibRail): { name: string; detail: unknown }[] => {
  const out: { name: string; detail: unknown }[] = [];
  for (const name of ["lib-album-rename", "lib-album-new"]) rail.addEventListener(name, (e) => out.push({ name, detail: (e as CustomEvent).detail }));
  return out;
};

describe("lib-rail rows, inline rename and the new album row", () => {
  it("draws every row as a compact list item and marks the current one selected", async () => {
    const rail = await mount();
    const items = [...rail.shadowRoot!.querySelectorAll("af-list-item")];
    expect(items.length).toBeGreaterThan(2);
    expect(items.every((i) => i.getAttribute("density") === "compact")).toBe(true);
    expect(items.filter((i) => i.hasAttribute("selected"))).toHaveLength(1);
  });

  it("draws the current row's icon filled and every other one as an outline", async () => {
    const rail = await mount();
    const icons = (): HTMLElement[] => [...rail.shadowRoot!.querySelectorAll<HTMLElement>("af-list-item af-icon[slot=leading]")];
    expect(icons().filter((i) => i.hasAttribute("filled"))).toHaveLength(1);
    expect(icons().find((i) => i.hasAttribute("filled"))!.getAttribute("name")).toBe("album");
    rail.current = "all";
    await rail.updateComplete;
    expect(icons().find((i) => i.hasAttribute("filled"))!.getAttribute("name")).toBe("library");
  });

  it("gives every row its own icon: all, album, new album, upload, media, download and trash", async () => {
    const rail = await mount();
    rail.importsCount = 1;
    await rail.updateComplete;
    const names = [...rail.shadowRoot!.querySelectorAll("af-list-item af-icon[slot=leading]")].map((i) => i.getAttribute("name"));
    expect(names).toEqual(["library", "album", "plus", "upload", "media", "download", "trash"]);
  });

  it("goes to a scope when its row is activated", async () => {
    const rail = await mount();
    const seen: unknown[] = [];
    rail.addEventListener("lib-go", (e) => seen.push((e as CustomEvent).detail));
    rail.shadowRoot!.querySelectorAll("af-list-item")[0]!.dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    expect(seen).toEqual(["all"]);
  });

  it("renames an album when the field loses focus with a new name, and not when nothing changed", async () => {
    const rail = await mount();
    const seen = events(rail);
    rail.startRename("a1");
    await rail.updateComplete;
    field(rail).value = "Reise 2026";
    field(rail).dispatchEvent(new FocusEvent("blur"));
    await rail.updateComplete;
    expect(seen).toEqual([{ name: "lib-album-rename", detail: { id: "a1", name: "Reise 2026" } }]);
    expect(field(rail)).toBeNull();
    seen.length = 0;
    rail.startRename("a1");
    await rail.updateComplete;
    field(rail).value = "Reise";
    field(rail).dispatchEvent(new FocusEvent("blur"));
    await rail.updateComplete;
    expect(seen).toEqual([]);
  });

  it("says a name another album has is taken and keeps the old name, as the new album dialog does", async () => {
    const rail = await mount();
    rail.albums = [album, { id: "a2", name: "Familie", image_ids: [] } as unknown as Album];
    const seen = events(rail);
    rail.startRename("a1");
    await rail.updateComplete;
    field(rail).value = "familie ";
    field(rail).dispatchEvent(new CustomEvent("af-input", { detail: "familie " }));
    await rail.updateComplete;
    expect(field(rail).hasAttribute("error")).toBe(true);
    expect((field(rail) as unknown as { helper: string }).helper).toBe("Ein Album mit diesem Namen gibt es schon.");
    field(rail).dispatchEvent(new FocusEvent("blur"));
    await rail.updateComplete;
    expect(seen).toEqual([]);
  });

  it("asks the view for the new album dialog and keeps the row in place, without an inline field", async () => {
    const rail = await mount();
    const seen = events(rail);
    const add = rail.shadowRoot!.querySelector("af-list-item.add")!;
    add.dispatchEvent(new CustomEvent("af-activate"));
    await rail.updateComplete;
    expect(seen.map((e) => e.name)).toEqual(["lib-album-new"]);
    expect(rail.shadowRoot!.querySelector("af-list-item.add")).toBe(add);
    expect(field(rail)).toBeNull();
  });

  it("shows the trash row to an admin only, like the phone's scope menu", async () => {
    const rail = await mount();
    const trashRow = (): boolean => [...rail.shadowRoot!.querySelectorAll("af-icon")].some((i) => i.getAttribute("name") === "trash");
    expect(trashRow()).toBe(true);
    rail.admin = false;
    await rail.updateComplete;
    expect(trashRow()).toBe(false);
  });

  it("offers no new album row to a non-admin", async () => {
    const rail = await mount();
    rail.admin = false;
    await rail.updateComplete;
    expect(rail.shadowRoot!.querySelector("af-list-item.add")).toBeNull();
  });
});
