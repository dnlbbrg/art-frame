// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { layerPhaseContext, type LayerPhase } from "../../src/data/activity";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { deepActiveElement } from "../../src/styles/focus";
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

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
type Field = HTMLElement & { value: string; error: boolean; helper: string };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount(size: "wide" | "narrow" = "wide") {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const phase = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  const routes: string[] = [];
  host.addEventListener("af-navigate", (e) => routes.push((e as CustomEvent<string>).detail));
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute("/library");
  host.append(view);
  document.body.append(host);
  await settle(view);
  const create = vi.spyOn(store.actions, "createAlbum");
  const toast = vi.spyOn(store, "toast");
  return { store, view, routes, create, toast, phase };
}

const root = (view: View) => view.shadowRoot!;
const rail = (view: View) => root(view).querySelector("lib-rail")!;
const railAdd = (view: View) => rail(view).shadowRoot!.querySelector<HTMLElement>("af-list-item.add")!;
/** The new album dialog is the one whose primary creates an album. */
const dialog = (view: View) => root(view).querySelector('[data-action="create-album"]')!.closest("af-dialog") as HTMLElement & { open: boolean };
const field = (view: View) => dialog(view).querySelector("af-field") as Field;
const primary = (view: View) => dialog(view).querySelector<HTMLElement & { disabled: boolean }>('[data-action="create-album"]')!;
const toggle = (view: View) => dialog(view).querySelector("af-checkbox") as (HTMLElement & { checked: boolean; label: string }) | null;

async function type(view: View, value: string): Promise<void> {
  field(view).dispatchEvent(new CustomEvent("af-input", { detail: value }));
  await settle(view);
}

async function openFromRail(view: View): Promise<void> {
  railAdd(view).dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
  await settle(view);
}

describe("new album dialog", () => {
  it("opens from the rail row with a labelled name field, an explanation and a disabled primary", async () => {
    const { view } = await mount();
    expect(dialog(view).open).toBe(false);
    await openFromRail(view);
    expect(dialog(view).open).toBe(true);
    expect(dialog(view).getAttribute("heading")).toBe("Neues Album");
    expect(dialog(view).getAttribute("sub")).toContain("Diashow");
    expect(field(view).getAttribute("label")).toBe("Name");
    expect(field(view).hasAttribute("autofocus")).toBe(true);
    expect(primary(view).textContent).toContain("Album anlegen");
    expect(primary(view).disabled).toBe(true);
    // the rail row stays a row: no inline field takes its place
    expect(railAdd(view)).toBeTruthy();
    expect(rail(view).shadowRoot!.querySelector("af-field")).toBeNull();
  });

  it("keeps the primary disabled for a blank name and for a duplicate, and says why for the duplicate", async () => {
    const { view } = await mount();
    await openFromRail(view);
    await type(view, "   ");
    expect(primary(view).disabled).toBe(true);
    expect(field(view).error).toBe(false);
    await type(view, " familie ");
    expect(primary(view).disabled).toBe(true);
    expect(field(view).error).toBe(true);
    expect(field(view).helper).toBe("Ein Album mit diesem Namen gibt es schon.");
    await type(view, "Sommer am See");
    expect(primary(view).disabled).toBe(false);
    expect(field(view).helper).toBe("");
  });

  it("does not create a duplicate on Enter", async () => {
    const { view, create } = await mount();
    await openFromRail(view);
    await type(view, "Reisen");
    field(view).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await settle(view);
    expect(create).not.toHaveBeenCalled();
    expect(dialog(view).open).toBe(true);
  });

  it("creates on Enter through the store, selects the new album in the rail and confirms with a toast", async () => {
    const { view, routes, create, toast, store } = await mount();
    await openFromRail(view);
    await type(view, "Sommer am See");
    field(view).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await settle(view);
    expect(create).toHaveBeenCalledWith("Sommer am See", undefined);
    const album = store.state.albums.find((a) => a.name === "Sommer am See")!;
    expect(routes.at(-1)).toBe(`/library/album/${album.id}`);
    expect(toast).toHaveBeenCalledWith("Album „Sommer am See“ angelegt", { tone: "green" });
    expect(dialog(view).open).toBe(false);
    view.route = parseRoute(routes.at(-1)!);
    await settle(view);
    expect(rail(view).current).toBe(`album:${album.id}`);
    expect(rail(view).shadowRoot!.textContent).toContain("Sommer am See");
  });

  it("cancels on Escape without creating and gives the focus back to the rail row", async () => {
    const { view, create } = await mount();
    const row = railAdd(view).shadowRoot!.querySelector<HTMLElement>("button, a, [tabindex]")!;
    row.focus();
    await openFromRail(view);
    expect(deepActiveElement()).not.toBe(row);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await settle(view);
    expect(dialog(view).open).toBe(false);
    expect(create).not.toHaveBeenCalled();
    expect(deepActiveElement()).toBe(row);
  });

  it("is closed when the page goes to the back of the stack, so the way back finds no old dialog", async () => {
    const { view, phase } = await mount();
    await openFromRail(view);
    (view as unknown as { addOpen: boolean }).addOpen = true;
    phase.setValue("outgoing");
    phase.setValue("hidden");
    phase.setValue("active");
    await settle(view);
    expect(dialog(view).open).toBe(false);
    expect((view as unknown as { addOpen: boolean }).addOpen).toBe(false);
  });

  it("offers the selected pictures as a checked option and adds them", async () => {
    const { view, create, toast } = await mount();
    const ids = ["img-0001", "img-0002", "img-0003"];
    Object.assign(view, { selecting: true, selected: new Set(ids) });
    await settle(view);
    await openFromRail(view);
    expect(toggle(view)!.label).toBe("3 ausgewählte Bilder hinzufügen");
    expect(toggle(view)!.checked).toBe(true);
    await type(view, "Sommer am See");
    primary(view).click();
    await settle(view);
    expect(create).toHaveBeenCalledWith("Sommer am See", ids);
    expect(toast).toHaveBeenCalledWith("Album „Sommer am See“ mit 3 Bildern angelegt", { tone: "green" });
  });

  it("leaves the selected pictures out when the option is switched off, and shows no option without a selection", async () => {
    const { view, create } = await mount();
    await openFromRail(view);
    expect(toggle(view)).toBeNull();
    dialog(view).querySelector<HTMLElement>("af-button[variant=quiet]")!.click();
    await settle(view);
    Object.assign(view, { selecting: true, selected: new Set(["img-0001"]) });
    await settle(view);
    await openFromRail(view);
    toggle(view)!.dispatchEvent(new CustomEvent("af-change", { detail: false }));
    await type(view, "Leer");
    primary(view).click();
    await settle(view);
    expect(create).toHaveBeenCalledWith("Leer", undefined);
  });

  it("the Zu Album picker creates through the same dialog with its pictures", async () => {
    const { view, create } = await mount();
    Object.assign(view, { pickAlbum: ["img-0004"] });
    await settle(view);
    const entry = root(view).querySelector<HTMLElement>("af-list-item.new")!;
    expect(entry.textContent).toContain("Neues Album");
    // no inline name field in the picker any more: the dialog holds the only one, and it is closed
    expect(root(view).querySelectorAll("af-dialog af-field").length).toBe(0);
    entry.dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    await settle(view);
    expect(dialog(view).open).toBe(true);
    expect(toggle(view)!.label).toBe("1 ausgewähltes Bild hinzufügen");
    await type(view, "Neu");
    primary(view).click();
    await settle(view);
    expect(create).toHaveBeenCalledWith("Neu", ["img-0004"]);
  });

  it("on a phone the scope menu offers the same dialog, since no rail shows there", async () => {
    const { view } = await mount("narrow");
    const menu = root(view).querySelector("af-menu.scope") as HTMLElement & { items: { id: string; label: string }[] };
    expect(menu.items.find((i) => i.id === "new-album")?.label).toBe("Neues Album");
    menu.dispatchEvent(new CustomEvent("af-select", { detail: { id: "new-album" } }));
    await settle(view);
    expect(dialog(view).open).toBe(true);
  });
});

describe("pictures dropped on an album row", () => {
  it("go straight in: the Zu Album picker never opens while the picture lands", async () => {
    const { view, store } = await mount();
    const album = store.state.albums.find((a) => a.image_ids.length === 0)!;
    const update = vi.spyOn(store.actions, "updateImage");
    const fresh = store.image("img-0004")!;
    rail(view).dispatchEvent(new CustomEvent("lib-drop", { detail: { album: `album:${album.id}`, ids: [fresh.id] }, bubbles: true, composed: true }));
    await view.updateComplete;
    const picker = [...root(view).querySelectorAll<HTMLElement & { open: boolean }>("af-dialog")].find((d) => d.querySelector(".picker"));
    expect(picker?.open ?? false).toBe(false);
    expect((view as unknown as { pickAlbum: unknown }).pickAlbum).toBeNull();
    await settle(view);
    expect(update).toHaveBeenCalledWith(fresh.id, { albums: [...fresh.albums, album.id] });
  });
});
