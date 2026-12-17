// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import type { FixtureName } from "../src/data/fixtures";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { PROGRESS_KEY } from "../src/views/onboarding/logic";
import type { AfViewWall } from "../src/views/wall/wall-view";
import type { AfWallStage } from "../src/views/wall/wall-stage";
import type { MenuItem } from "../src/components/af-menu";

/*
 * The default place is the "Übersicht" and always shows every frame. No frame leaves or joins it
 * by hand and it is never renamed or deleted. A place of its own (also one the user named "Alle Rahmen" before) keeps
 * removing, adding, renaming and deleting.
 */

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../src/views/wall/wall-view");
  await import("../src/views/onboarding/onboarding-view");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

type Kind = "overview" | "room" | "legacy";

interface Rig {
  view: AfViewWall;
  store: Store;
  stage: AfWallStage;
}

const settle = async (el: { updateComplete: Promise<unknown> }): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};

/**
 * The overview of the first run, a room of the default fixture, or a place a user named "Alle Rahmen" before the
 * Übersicht existed (an ordinary place with every frame on it).
 */
async function mount(kind: Kind, size: PanelSize = "wide"): Promise<Rig> {
  const fixture: FixtureName = kind === "room" ? "default" : "firstrun";
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  let placeId = store.state.places[0]!.id;
  if (kind === "legacy") {
    const overview = store.state.places[0]!;
    const place = await store.actions.createPlace("Alle Rahmen", overview.background_id);
    await store.actions.setPlacements(place.id, overview.placements);
    placeId = place.id;
  }
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [placeId], path: `/wall/${placeId}`, query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await settle(view);
  const stage = view.shadowRoot!.querySelector("af-wall-stage") as AfWallStage;
  return { view, store, stage };
}

const placeOf = (rig: Rig) => rig.store.state.places.find((p) => p.id === rig.view.route!.params[0])!;
const slotOf = (stage: AfWallStage): HTMLElement => stage.shadowRoot!.querySelector(".slot") as HTMLElement;
const ids = (items: readonly MenuItem[]): string[] => items.map((i) => i.id);
const edit = async (rig: Rig): Promise<void> => {
  await (rig.view as unknown as { enterEdit(): Promise<void> }).enterEdit();
  await settle(rig.view);
};
const select = async (rig: Rig, id: string): Promise<void> => {
  rig.stage.dispatchEvent(new CustomEvent("wall-select", { detail: id, bubbles: true, composed: true }));
  await settle(rig.view);
};
const removedToasts = (store: Store): number => store.state.toasts.filter((t) => t.text.includes("entfernt")).length;

describe("the Übersicht holds every frame", () => {
  it("is named Übersicht and offered no removal in the frame menu, the touch sheet or the right click menu", async () => {
    const rig = await mount("overview");
    expect(placeOf(rig).name).toBe("Übersicht");
    expect(ids(rig.stage.frameMenu())).toEqual(["rotate", "slot"]);
    const id = slotOf(rig.stage).dataset.id!;
    await edit(rig);
    await select(rig, id);
    const chipMenu = rig.stage.shadowRoot!.querySelector(".slot.selected af-menu") as unknown as { items: MenuItem[] };
    expect(ids(chipMenu.items)).toEqual(["rotate", "slot"]);
    slotOf(rig.stage).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, composed: true, cancelable: true, clientX: 9, clientY: 9 }));
    await settle(rig.view);
    const context = rig.stage.shadowRoot!.querySelector("af-menu.context") as unknown as { items: MenuItem[] };
    expect(ids(context.items)).toEqual(["pick", "details", "move", "rotate", "slot"]);
  });

  it.each(["room", "legacy"] as const)("a %s place still offers removal in every menu", async (kind) => {
    const rig = await mount(kind);
    expect(ids(rig.stage.frameMenu())).toEqual(["rotate", "slot", "remove"]);
    slotOf(rig.stage).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, composed: true, cancelable: true, clientX: 9, clientY: 9 }));
    await settle(rig.view);
    const context = rig.stage.shadowRoot!.querySelector("af-menu.context") as unknown as { items: MenuItem[] };
    expect(ids(context.items).at(-1)).toBe("remove");
  });

  it("ignores the Delete key on the Übersicht: no frame leaves, no removed toast", async () => {
    const rig = await mount("overview");
    const before = placeOf(rig).placements.length;
    const id = slotOf(rig.stage).dataset.id!;
    await edit(rig);
    await select(rig, id);
    for (const key of ["Delete", "Backspace"]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true });
      slotOf(rig.stage).dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    await settle(rig.view);
    expect((rig.view as unknown as { draft: unknown[] }).draft).toHaveLength(before);
    expect(removedToasts(rig.store)).toBe(0);
  });

  it.each(["room", "legacy"] as const)("the Delete key removes a frame from a %s place with an undo toast", async (kind) => {
    const rig = await mount(kind);
    const before = placeOf(rig).placements.length;
    const id = slotOf(rig.stage).dataset.id!;
    await edit(rig);
    await select(rig, id);
    slotOf(rig.stage).dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, composed: true, cancelable: true }));
    await settle(rig.view);
    expect((rig.view as unknown as { draft: { device_id: string }[] }).draft.map((p) => p.device_id)).not.toContain(id);
    expect((rig.view as unknown as { draft: unknown[] }).draft).toHaveLength(before - 1);
    expect(removedToasts(rig.store)).toBe(1);
  });

  it("shows no remove button in the side panel of the Übersicht", async () => {
    const rig = await mount("overview");
    await select(rig, slotOf(rig.stage).dataset.id!);
    const panel = rig.view.shadowRoot!.querySelector("af-wall-frame-detail") as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.shadowRoot!.querySelector(".remove")).toBeNull();
  });

  it.each(["room", "legacy"] as const)("the side panel of a %s place removes the frame", async (kind) => {
    const rig = await mount(kind);
    const before = placeOf(rig).placements.length;
    await select(rig, slotOf(rig.stage).dataset.id!);
    const panel = rig.view.shadowRoot!.querySelector("af-wall-frame-detail") as HTMLElement;
    (panel.shadowRoot!.querySelector(".remove af-button") as HTMLElement).click();
    await settle(rig.view);
    await vi.waitFor(() => expect(placeOf(rig).placements.length).toBe(before - 1));
    expect(removedToasts(rig.store)).toBe(1);
  });

  it.each(["wide", "narrow"] as const)("offers no Rahmen hinzufügen while editing the Übersicht (%s)", async (size) => {
    const rig = await mount("overview", size);
    await edit(rig);
    expect(rig.view.shadowRoot!.querySelector(".add-trigger")).toBeNull();
  });

  it.each(["room", "legacy"] as const)("offers Rahmen hinzufügen while editing a %s place", async (kind) => {
    const rig = await mount(kind);
    await edit(rig);
    expect(rig.view.shadowRoot!.querySelector(".add-trigger")).not.toBeNull();
  });

  it("offers no Rahmen platzieren on an empty Übersicht, an empty room does", async () => {
    const rig = await mount("overview");
    rig.store.applyEvent({ type: "places", places: [{ ...placeOf(rig), name: "", placements: [] }] });
    await settle(rig.view);
    expect(rig.view.shadowRoot!.querySelector(".place-empty")).not.toBeNull();
    expect(rig.view.shadowRoot!.querySelector(".place-empty af-button")).toBeNull();
    const room = await mount("room");
    room.store.applyEvent({ type: "places", places: room.store.state.places.map((p) => (p.id === placeOf(room).id ? { ...p, placements: [] } : p)) });
    await settle(room.view);
    expect(room.view.shadowRoot!.querySelector(".place-empty af-button")?.textContent?.trim()).toBe("Rahmen platzieren");
  });

  it("offers neither rename nor delete in the place menu of the Übersicht, the photo and the order stay", async () => {
    const rig = await mount("overview");
    await rig.store.actions.createPlace("Flur", placeOf(rig).background_id);
    await settle(rig.view);
    const more = rig.view.shadowRoot!.querySelector(".tools af-menu") as unknown as { items: MenuItem[] };
    expect(ids(more.items)).toEqual(["background", "photo-upload", "order"]);
  });

  it("offers neither rename nor delete in the narrow place sheet of the Übersicht", async () => {
    const rig = await mount("overview", "narrow");
    const sheet = rig.view.shadowRoot!.querySelector("af-m-actions") as unknown as { items: { id: string }[] };
    expect(sheet.items.map((i) => i.id)).toEqual(["background", "photo-upload"]);
  });

  it.each(["room", "legacy"] as const)("a %s place keeps rename and delete in its place menu", async (kind) => {
    const rig = await mount(kind);
    const more = rig.view.shadowRoot!.querySelector(".tools af-menu") as unknown as { items: MenuItem[] };
    expect(ids(more.items)).toEqual(["rename", "background", "photo-upload", "order", "delete"]);
  });
});

describe("the Übersicht in the first run", () => {
  async function walls(): Promise<{ el: HTMLElement; store: Store }> {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ step: "walls", done: [], later: false, finished: false }));
    const store = new Store();
    await store.start(createMockTransport({ fixture: "firstrun", delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    const el = document.createElement("af-view-onboarding");
    host.append(el);
    document.body.append(host);
    hosts.push(host);
    await settle(el as unknown as { updateComplete: Promise<unknown> });
    return { el, store };
  }

  it("shows a note instead of the name field and the frame checkboxes, and its stage removes nothing", async () => {
    const { el } = await walls();
    const root = el.shadowRoot!;
    expect(root.querySelector(".helper.overview")?.textContent).toBe("Die Übersicht zeigt immer alle deine Rahmen. Für einen Raum legst du eine weitere Wand an.");
    expect(root.querySelector(".panel af-field")).toBeNull();
    expect(root.querySelector("af-checkbox")).toBeNull();
    expect((root.querySelector("af-wall-stage") as AfWallStage).removable).toBe(false);
  });

  it("gives a new wall its name field, its frame checkboxes and removal", async () => {
    const { el, store } = await walls();
    const add = [...el.shadowRoot!.querySelectorAll<HTMLElement>(".places af-button")].find((b) => b.textContent?.trim() === "Weitere Wand")!;
    add.click();
    await vi.waitFor(() => expect(store.state.places).toHaveLength(2));
    await settle(el as unknown as { updateComplete: Promise<unknown> });
    const root = el.shadowRoot!;
    expect(root.querySelector(".helper.overview")).toBeNull();
    expect(root.querySelector(".panel af-field")).not.toBeNull();
    expect(root.querySelectorAll("af-checkbox").length).toBe(store.state.frames.length);
    expect((root.querySelector("af-wall-stage") as AfWallStage).removable).toBe(true);
  });
});
