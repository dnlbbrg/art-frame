// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { FakeResizeObserver, pointer } from "./drag-places-support";
import { TOUCH_HOLD } from "../src/components/af-drag-ghost";
import type { AfViewWall } from "../src/views/wall/wall-view";
import type { AfWallPicker, WallDrag } from "../src/views/wall/wall-picker";
import type { AfWallStage } from "../src/views/wall/wall-stage";

/**
 * Every drag place runs on the one engine (af-drag-ghost) and still hands its drop to the handler it had before,
 * with the same payload: the wall's `wall-drag` and `send(imageId, frame)`, the library's `lib-drop` {album, ids}.
 */

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../src/views/wall/wall-view");
  await import("../src/views/library/lib-grid");
  await import("../src/views/library/lib-rail");
  await import("../src/views/frames/frames-view");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const settle = async (el: { updateComplete: Promise<unknown> }): Promise<void> => {
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
};

async function mountWall(size: "wide" | "narrow" = "wide"): Promise<{ view: AfViewWall; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await settle(view);
  await settle(view);
  return { view, store };
}

describe("phone wall: a picture held in the picker sheet onto a frame", () => {
  async function openSheet() {
    const { view, store } = await mountWall("narrow");
    const frameId = store.state.frames[0]!.info.device_id;
    view["selectedId"] = frameId;
    view["pickerOpen"] = true;
    await settle(view);
    const picker = view.shadowRoot!.querySelector<AfWallPicker>('af-wall-picker[layout="grid"]')!;
    expect(picker, "the picker holds its own sheet").toBeTruthy();
    const sheet = picker.shadowRoot!.querySelector<HTMLElement & { aside: boolean }>("af-sheet[detent=full]")!;
    await vi.waitFor(() => expect(picker.shadowRoot!.querySelector("af-thumb.tile")).toBeTruthy(), { timeout: 2000 });
    const stage = view.shadowRoot!.querySelector<AfWallStage>("af-wall-stage:not(.ghost)")!;
    const area = { left: 150, top: 120, width: 42, height: 56 };
    vi.spyOn(stage, "frameAt").mockImplementation((x, y) => (x >= 140 && x <= 200 && y >= 110 && y <= 190 ? frameId : null));
    vi.spyOn(stage, "pictureRect").mockReturnValue(area);
    return { view, store, frameId, sheet, picker, stage, area };
  }

  it("a finger's hold lifts the picture, the sheet steps aside, the drop sends to the frame and the ghost outlives the sheet", async () => {
    const { view, frameId, sheet, picker, area } = await openSheet();
    const send = vi.spyOn(picker, "send").mockResolvedValue(true);
    const tile = picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!;
    tile.dispatchEvent(pointer("pointerdown", 100, 600, "touch"));
    await new Promise((r) => setTimeout(r, TOUCH_HOLD + 20));
    const session = picker.drag!;
    expect(session.state, "held: lifted").toBe("drag");
    // the ghost hangs in the view's root, not in the sheet's picker that closes after the send
    expect(view.shadowRoot!.querySelector("af-drag-ghost")).toBe(session.ghost);
    window.dispatchEvent(pointer("pointermove", 120, 400, "touch"));
    await settle(view);
    expect(sheet.aside, "the sheet steps aside for the wall").toBe(true);
    const frameSheet = [...view.shadowRoot!.querySelectorAll<HTMLElement & { aside: boolean }>("af-sheet")].find((el) => el.querySelector("af-wall-frame-detail"))!;
    expect(frameSheet.aside, "and the frame's sheet under it").toBe(true);
    expect(sheet.hasAttribute("aside")).toBe(true);
    window.dispatchEvent(pointer("pointermove", 170, 150, "touch"));
    expect(session.target?.id).toBe(frameId);
    expect(session.snapped).toEqual(area);
    window.dispatchEvent(pointer("pointerup", 170, 150, "touch"));
    expect(send).toHaveBeenCalledWith(expect.any(String), frameId);
    await settle(view);
    expect(sheet.aside, "aside through the landing").toBe(true);
    expect(session.ghost?.dataset.phase).toBe("land");
    // the send closes the sheets (the picker stays mounted so its sheet animates closed): the landing goes on in the view's root
    view["pickerOpen"] = false;
    await settle(view);
    expect(picker.open).toBe(false);
    expect(session.state).toBe("ending");
    expect(session.ghost?.isConnected).toBe(true);
  });

  it("a cancel brings the sheet back while the picture flies home; a failed send brings it back too", async () => {
    const { view, sheet, picker } = await openSheet();
    const tile = picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!;
    tile.dispatchEvent(pointer("pointerdown", 100, 600));
    window.dispatchEvent(pointer("pointermove", 100, 560));
    expect(picker.drag?.state, "a mouse in the sheet lifts on any pull").toBe("drag");
    await settle(view);
    expect(sheet.aside).toBe(true);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await settle(view);
    expect(sheet.aside).toBe(false);

    const send = vi.spyOn(picker, "send").mockResolvedValue(false);
    tile.dispatchEvent(pointer("pointerdown", 100, 600));
    window.dispatchEvent(pointer("pointermove", 100, 560));
    await picker.drag!.ghost!.updateComplete;
    window.dispatchEvent(pointer("pointermove", 170, 150));
    window.dispatchEvent(pointer("pointerup", 170, 150));
    expect(send).toHaveBeenCalled();
    await settle(view);
    expect(sheet.aside).toBe(false);
  });

  it("a card of the frame row under the wall takes the picture too, with its drop outline", async () => {
    const { view, store, picker } = await openSheet();
    const other = store.state.frames.find((f) => view.shadowRoot!.querySelector(`.frames-here .card[data-id="${f.info.device_id}"]`))!.info.device_id;
    const card = view.shadowRoot!.querySelector<HTMLElement>(`.frames-here .card[data-id="${other}"]`)!;
    vi.spyOn(card, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ x: 200, y: 500, width: 130, height: 160 }));
    const send = vi.spyOn(picker, "send").mockResolvedValue(true);
    const tile = picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!;
    tile.dispatchEvent(pointer("pointerdown", 100, 700));
    window.dispatchEvent(pointer("pointermove", 100, 660));
    await picker.drag!.ghost!.updateComplete;
    window.dispatchEvent(pointer("pointermove", 260, 580));
    expect(picker.drag!.target?.id).toBe(other);
    await settle(view);
    expect(card.getAttribute("data-drop")).toBe("over");
    window.dispatchEvent(pointer("pointerup", 260, 580));
    expect(send).toHaveBeenCalledWith(expect.any(String), other);
  });

  it("a sheet opened again comes up in place, and the sheet's grid scrolls under a finger", async () => {
    const { view, sheet, picker } = await openSheet();
    view["sheetAside"] = true;
    view["pickerOpen"] = false;
    await settle(view);
    view["pickerOpen"] = true;
    await settle(view);
    expect(sheet.aside).toBe(false);
    // after a send closed both, a tap on a frame opens its sheet in place
    view["sheetAside"] = true;
    view["pickerOpen"] = false;
    view["selectedId"] = "";
    await settle(view);
    view["selectedId"] = view["store"].value.state.frames[0]!.info.device_id;
    await settle(view);
    const frameSheet = [...view.shadowRoot!.querySelectorAll<HTMLElement & { aside: boolean }>("af-sheet")].find((el) => el.querySelector("af-wall-frame-detail"))!;
    expect(frameSheet.aside).toBe(false);
    const css = (picker.constructor as unknown as { styles: { cssText: string }[] }).styles.map((c) => c.cssText).join("\n");
    expect(css).toMatch(/\.grid \.tile\s*\{[^}]*touch-action:\s*pan-y/);
  });
});

describe("wall tray onto a frame", () => {
  it("hands the drop to the wall's send with the same payload, and the ghost morphs to the frame's picture area", async () => {
    const { view } = await mountWall();
    const picker = view.shadowRoot!.querySelector<AfWallPicker>("af-wall-picker.tray")!;
    const stage = view.shadowRoot!.querySelector<AfWallStage>("af-wall-stage:not(.ghost)")!;
    await vi.waitFor(() => expect(picker.shadowRoot!.querySelector("af-thumb.tile")).toBeTruthy(), { timeout: 2000 });
    const tile = picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!;
    const frameId = view["store"].value.state.frames[0]!.info.device_id;
    const area = { left: 600, top: 100, width: 120, height: 160 };
    // happy-dom has no layout: the stage answers for one frame at (600..720, 100..260)
    vi.spyOn(stage, "frameAt").mockImplementation((x, y) => (x >= 600 && x <= 720 && y >= 100 && y <= 260 ? frameId : null));
    vi.spyOn(stage, "pictureRect").mockReturnValue(area);
    const send = vi.spyOn(picker, "send").mockResolvedValue(true);
    const events: WallDrag[] = [];
    picker.addEventListener("wall-drag", (e) => events.push((e as CustomEvent<WallDrag>).detail));

    tile.dispatchEvent(pointer("pointerdown", 200, 700));
    window.dispatchEvent(pointer("pointermove", 200, 680));
    expect(picker.drag?.state).toBe("drag");
    await picker.drag!.ghost!.updateComplete;
    await Promise.resolve();
    window.dispatchEvent(pointer("pointermove", 650, 150));
    const session = picker.drag!;
    expect(session.target?.id).toBe(frameId);
    expect(session.target?.shape).toEqual(area);
    expect(session.ghost!.dataset.phase).toBe("over");
    // the picture already sits in the frame's picture area (its bezel, mat and drop ring stay in sight)
    expect(session.rect).toEqual(area);
    await view.updateComplete;
    expect(stage.dropTarget, "the frame shows the drop outline").toBe(frameId);
    window.dispatchEvent(pointer("pointerup", 650, 150));

    const imageId = events[0]!.imageId;
    const phases = events.map((e) => e.phase);
    expect(phases[0]).toBe("start");
    expect(phases.at(-1)).toBe("drop");
    expect(new Set(phases.slice(1, -1))).toEqual(new Set(["move"]));
    expect(events.at(-1)).toEqual({ imageId, x: 650, y: 150, phase: "drop" });
    expect(send).toHaveBeenCalledWith(imageId, frameId);
    // the ghost flies into the picture area
    expect(session.rect).toEqual(area);
  });

  it("a drop while the connection is lost is no send: the frame says why and the picture flies back", async () => {
    const { view, store } = await mountWall();
    const picker = view.shadowRoot!.querySelector<AfWallPicker>("af-wall-picker.tray")!;
    const stage = view.shadowRoot!.querySelector<AfWallStage>("af-wall-stage:not(.ghost)")!;
    await vi.waitFor(() => expect(picker.shadowRoot!.querySelector("af-thumb.tile")).toBeTruthy(), { timeout: 2000 });
    const frameId = store.state.frames[0]!.info.device_id;
    vi.spyOn(stage, "frameAt").mockReturnValue(frameId);
    vi.spyOn(stage, "pictureRect").mockReturnValue({ left: 600, top: 100, width: 120, height: 160 });
    const send = vi.spyOn(picker, "send").mockResolvedValue(true);
    (store.state as { connected: boolean }).connected = false;
    picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!.dispatchEvent(pointer("pointerdown", 200, 700));
    window.dispatchEvent(pointer("pointermove", 200, 680));
    await picker.drag!.ghost!.updateComplete;
    await Promise.resolve();
    window.dispatchEvent(pointer("pointermove", 650, 150));
    const session = picker.drag!;
    expect(session.target?.accepts).toBe(false);
    expect(session.ghost!.reason).toBe("No connection. Sending works again once it is back.");
    window.dispatchEvent(pointer("pointerup", 650, 150));
    expect(send).not.toHaveBeenCalled();
    (store.state as { connected: boolean }).connected = true;
  });

  it("no frame label sits beside the frame the picture goes into, nor after it landed", async () => {
    const { view, store } = await mountWall();
    const picker = view.shadowRoot!.querySelector<AfWallPicker>("af-wall-picker.tray")!;
    const stage = view.shadowRoot!.querySelector<AfWallStage>("af-wall-stage:not(.ghost)")!;
    await vi.waitFor(() => expect(picker.shadowRoot!.querySelector("af-thumb.tile")).toBeTruthy(), { timeout: 2000 });
    void store;
    const frameId = stage.placements[0]!.device_id;
    vi.spyOn(stage, "frameAt").mockReturnValue(frameId);
    vi.spyOn(stage, "pictureRect").mockReturnValue({ left: 600, top: 100, width: 120, height: 160 });
    vi.spyOn(picker, "send").mockResolvedValue(true);
    const shown = (): string[] => (stage as unknown as { shownIds(): string[] }).shownIds();
    // the pointer rested on the frame before the drag: its label shows
    (stage as unknown as { hovered: string }).hovered = frameId;
    expect(shown()).toEqual([frameId]);
    picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!.dispatchEvent(pointer("pointerdown", 200, 700));
    window.dispatchEvent(pointer("pointermove", 200, 680));
    await settle(view);
    expect(stage.carrying).toBe(true);
    expect(shown(), "no label while the picture is in the air").toEqual([]);
    // not even a focused frame's label: nothing sits beside the frame the picture glides into
    (stage as unknown as { focused: string }).focused = frameId;
    expect(shown()).toEqual([]);
    (stage as unknown as { focused: string }).focused = "";
    // a pointer entering a frame under the drag starts no hover label
    stage.shadowRoot!.querySelector<HTMLElement>(`.slot[data-id="${frameId}"]`)!.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    window.dispatchEvent(pointer("pointermove", 650, 150));
    window.dispatchEvent(pointer("pointerup", 650, 150));
    await settle(view);
    expect(stage.carrying).toBe(false);
    expect(shown(), "the frame it landed on shows no label until the pointer leaves it").toEqual([]);
  });

  it("edit mode sends a picture in the air home at once", async () => {
    const { view } = await mountWall();
    const picker = view.shadowRoot!.querySelector<AfWallPicker>("af-wall-picker.tray")!;
    await vi.waitFor(() => expect(picker.shadowRoot!.querySelector("af-thumb.tile")).toBeTruthy(), { timeout: 2000 });
    picker.shadowRoot!.querySelector<HTMLElement>("af-thumb.tile")!.dispatchEvent(pointer("pointerdown", 200, 700));
    window.dispatchEvent(pointer("pointermove", 200, 680));
    const session = picker.drag!;
    picker.finishDrag();
    expect(session.state).toBe("done");
    expect(picker.shadowRoot!.querySelector("af-drag-ghost")).toBeNull();
  });
});
