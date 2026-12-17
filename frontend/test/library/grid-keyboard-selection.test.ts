// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import type { GridItem, LibGrid } from "../../src/views/library/lib-grid";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  await import("../../src/views/library/lib-grid");
});
afterEach(() => document.body.replaceChildren());

const image = (n: number): ImageEntry =>
  ({ id: `img-${n}`, title: `Bild ${n}`, albums: [], focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", trashed_at: null, thumb_url: "", width: 1200, height: 1600 }) as unknown as ImageEntry;

async function mount(): Promise<{ grid: LibGrid; picked: Set<string>[] }> {
  const grid = document.createElement("lib-grid") as LibGrid;
  grid.items = Array.from({ length: 12 }, (_, i): GridItem => ({ kind: "image", key: `img-${i}`, image: image(i) }));
  const picked: Set<string>[] = [];
  // the page owns the selection: it hands what the grid asked for back
  grid.addEventListener("lib-select", (e) => {
    picked.push((e as CustomEvent<Set<string>>).detail);
    grid.selected = (e as CustomEvent<Set<string>>).detail;
  });
  document.body.append(grid);
  await grid.updateComplete;
  return { grid, picked };
}
const space = async (grid: LibGrid, key: string, shiftKey = false): Promise<void> => {
  const tile = grid.shadowRoot!.querySelector(`.cell[data-key="${key}"] af-thumb.tile`)!;
  tile.dispatchEvent(new KeyboardEvent("keydown", { key: " ", shiftKey, bubbles: true, composed: true, cancelable: true }));
  await grid.updateComplete;
};

describe("the library grid on Space", () => {
  it("chooses one picture and drops it again", async () => {
    const { grid, picked } = await mount();
    await space(grid, "img-2");
    expect([...picked.at(-1)!]).toEqual(["img-2"]);
    await space(grid, "img-2");
    expect([...picked.at(-1)!]).toEqual([]);
  });

  it("chooses every picture from the anchor to the one under Shift+Space, in either direction", async () => {
    const { grid, picked } = await mount();
    await space(grid, "img-3");
    await space(grid, "img-6", true);
    expect([...picked.at(-1)!].sort()).toEqual(["img-3", "img-4", "img-5", "img-6"]);
    await space(grid, "img-1", true);
    expect([...picked.at(-1)!].sort()).toEqual(["img-1", "img-2", "img-3", "img-4", "img-5", "img-6"]);
  });

  it("treats Shift+Space as a plain Space while there is no anchor", async () => {
    const { grid, picked } = await mount();
    await space(grid, "img-5", true);
    expect([...picked.at(-1)!]).toEqual(["img-5"]);
  });
});
