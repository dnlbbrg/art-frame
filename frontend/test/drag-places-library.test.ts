// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Album, ImageEntry } from "../src/api/contract";
import type { DropHit } from "../src/components/af-drag-ghost";
import { DUR } from "../src/styles/motion";
import { TOUCH_HOLD } from "../src/components/af-drag-ghost";
import type { GridItem, LibGrid } from "../src/views/library/lib-grid";
import type { LibRail } from "../src/views/library/lib-rail";
import { FakeResizeObserver, pointer } from "./drag-places-support";

/** The library places of the drag engine: pictures onto an album, a pen and a finger, the house tray's file drop. */

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../src/views/library/lib-grid");
  await import("../src/views/library/lib-rail");
  await import("../src/views/frames/frames-view");
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const image = (n: number): ImageEntry =>
  ({
    id: `img-${n}`,
    title: `Bild ${n}`,
    albums: [],
    focal: [0.5, 0.5],
    created_at: "2026-01-01T00:00:00Z",
    trashed_at: null,
    thumb_url: `/t${n}.webp`,
    avg_color: "#777777",
    width: 1200,
    height: 1600,
  }) as unknown as ImageEntry;

async function mountGrid(count: number, selected: string[] = []): Promise<LibGrid> {
  const grid = document.createElement("lib-grid") as LibGrid;
  grid.items = Array.from({ length: count }, (_, i): GridItem => ({ kind: "image", key: `img-${i}`, image: image(i) }));
  grid.selected = new Set(selected);
  document.body.append(grid);
  await grid.updateComplete;
  return grid;
}

async function mountRail(): Promise<LibRail> {
  const rail = document.createElement("lib-rail") as LibRail;
  rail.albums = [{ id: "a1", name: "Sommer", image_ids: [] } as unknown as Album];
  rail.admin = true;
  document.body.append(rail);
  await rail.updateComplete;
  return rail;
}

describe("library pictures onto an album", () => {
  it("the rail's album row takes the drop and fires lib-drop with the album and the ids, as before", async () => {
    const rail = await mountRail();
    const row = rail.shadowRoot!.querySelector<HTMLElement>('.row[data-album="album:a1"]')!;
    expect(row, "an album row is a drop target").toBeTruthy();
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ left: 0, top: 100, right: 200, bottom: 140, width: 200, height: 40, x: 0, y: 100, toJSON() {} } as DOMRect);
    const dropped: { album: string; ids: string[] }[] = [];
    rail.addEventListener("lib-drop", (e) => dropped.push((e as CustomEvent<{ album: string; ids: string[] }>).detail));
    expect(rail.dropAt(50, 50, ["img-1"])).toBeNull();
    const hit = rail.dropAt(50, 120, ["img-1", "img-2"])!;
    expect(hit.id).toBe("album:a1");
    expect(hit.accepts).toBe(true);
    await rail.updateComplete;
    expect(row.dataset.drop).toBe("over");
    hit.commit!();
    expect(dropped).toEqual([{ album: "album:a1", ids: ["img-1", "img-2"] }]);
    await rail.updateComplete;
    expect(row.classList.contains("took")).toBe(true);
    rail.endDrop();
    await rail.updateComplete;
    expect(row.dataset.drop).toBe("");
  });

  it("a dragged selection carries every selected id in grid order, with a count and a stack", async () => {
    const grid = await mountGrid(6, ["img-4", "img-1"]);
    const asked: (readonly string[])[] = [];
    const committed: string[][] = [];
    grid.dropAt = (x, y, ids): DropHit | null => {
      asked.push(ids);
      return x > 500 ? { id: "album:a1", accepts: true, shape: null, land: { left: 520, top: 100, width: 20, height: 20 }, commit: () => committed.push([...ids]) } : null;
    };
    const tile = grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="img-4"] af-thumb.tile')!;
    tile.dispatchEvent(pointer("pointerdown", 100, 100));
    window.dispatchEvent(pointer("pointermove", 140, 100));
    const session = grid.dragSession!;
    expect(session.state).toBe("drag");
    await session.ghost!.updateComplete;
    expect(session.ghost!.count).toBe(2);
    expect(session.ghost!.stack.map((p) => p.src)).toEqual(["/t1.webp"]);
    expect(tile.hasAttribute("dragging")).toBe(true);
    window.dispatchEvent(pointer("pointermove", 600, 110));
    window.dispatchEvent(pointer("pointerup", 600, 110));
    expect(asked.at(-1)).toEqual(["img-1", "img-4"]);
    expect(committed).toEqual([["img-1", "img-4"]]);
  });

  it("an unselected picture carries only itself, and a press without a target list starts nothing", async () => {
    vi.useFakeTimers();
    const grid = await mountGrid(4, ["img-2"]);
    const tile = grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="img-0"] af-thumb.tile')!;
    tile.dispatchEvent(pointer("pointerdown", 100, 100));
    expect(grid.dragSession, "no album rail: no drag").toBeUndefined();
    grid.selected = new Set();
    grid.dropAt = () => null;
    await grid.updateComplete;
    tile.dispatchEvent(pointer("pointerdown", 100, 100));
    window.dispatchEvent(pointer("pointermove", 140, 100));
    expect(grid.dragSession!.ghost!.count).toBe(1);
    window.dispatchEvent(pointer("pointerup", 300, 300));
    await vi.advanceTimersByTimeAsync(DUR.slow + 1);
    expect(grid.dragSession).toBeUndefined();
    expect(tile.hasAttribute("dragging")).toBe(false);
  });
});

describe("a pen and a finger in the library", () => {
  const albumHit = (x: number): DropHit | null => (x > 500 ? { id: "album:a1", accepts: true, shape: null } : null);

  it("a pen carries pictures like a mouse (the press goes to the drag engine, not to the long press)", async () => {
    const grid = await mountGrid(3);
    grid.dropAt = (x) => albumHit(x);
    grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="img-1"] af-thumb.tile')!.dispatchEvent(pointer("pointerdown", 100, 100, "pen"));
    window.dispatchEvent(new PointerEvent("pointermove", { clientX: 140, clientY: 100, pointerId: 7, pointerType: "pen", bubbles: true }));
    expect(grid.dragSession?.state).toBe("drag");
    grid.dragSession!.abort();
  });

  it("a finger holding a chosen picture lifts the selection; holding any other picture still chooses it", async () => {
    vi.useFakeTimers();
    const grid = await mountGrid(4, ["img-2"]);
    grid.dropAt = (x) => albumHit(x);
    const chosen = grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="img-2"] af-thumb.tile')!;
    chosen.dispatchEvent(pointer("pointerdown", 100, 100, "touch"));
    await vi.advanceTimersByTimeAsync(TOUCH_HOLD + 1);
    expect(grid.dragSession?.state).toBe("drag");
    grid.dragSession!.abort();
    window.dispatchEvent(pointer("pointerup", 100, 100, "touch"));
    grid.dispatchEvent(pointer("pointerup", 100, 100, "touch"));

    const chose: Set<string>[] = [];
    grid.addEventListener("lib-select", (e) => chose.push((e as CustomEvent<Set<string>>).detail));
    const other = grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="img-0"] af-thumb.tile')!;
    other.dispatchEvent(pointer("pointerdown", 100, 100, "touch"));
    await vi.advanceTimersByTimeAsync(600);
    expect(grid.dragSession, "an unchosen picture is chosen by the hold, not lifted").toBeUndefined();
    expect([...(chose.at(-1) ?? [])].sort()).toEqual(["img-0", "img-2"]);
  });
});

describe("the house tray's file drop outline", () => {
  it("stays while files move between the tray's children and goes when they leave it", async () => {
    await import("../src/views/frames/frames-tray");
    const view = document.createElement("af-frames-tray") as unknown as HTMLElement & { fileOver: boolean; onFileLeave: (e: DragEvent) => void };
    const tray = document.createElement("div");
    vi.spyOn(tray, "getBoundingClientRect").mockReturnValue({ left: 0, top: 500, right: 800, bottom: 700, width: 800, height: 200, x: 0, y: 500, toJSON() {} } as DOMRect);
    const leave = (x: number, y: number, related: Node | null = null): void => view.onFileLeave({ currentTarget: tray, relatedTarget: related, clientX: x, clientY: y } as unknown as DragEvent);
    view.fileOver = true;
    // a child to child move inside the tray (some browsers give no relatedTarget): the outline stays
    leave(400, 600);
    expect(view.fileOver).toBe(true);
    // out over the top edge: it goes
    leave(400, 480);
    expect(view.fileOver).toBe(false);
  });
});
