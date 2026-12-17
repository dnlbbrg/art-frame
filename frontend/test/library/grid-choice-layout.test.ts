// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import type { GridItem, LibGrid } from "../../src/views/library/lib-grid";

/** Fitting titles reads every tile's width, which lays the whole grid out: a choice must not do it. */
describe("library grid: choosing a picture", () => {
  let widthReads = 0;
  const proto = HTMLElement.prototype;

  beforeAll(async () => {
    globalThis.ResizeObserver ??= class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
    Object.defineProperty(proto, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        if (this.dataset.title !== undefined) widthReads += 1;
        return 160;
      },
    });
    await import("../../src/views/library/lib-grid");
  });
  afterEach(() => document.body.replaceChildren());

  const image = (n: number): ImageEntry =>
    ({ id: `img-${n}`, title: `Bild ${n}`, albums: [], focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", trashed_at: null, thumb_url: "", width: 1200, height: 1600 }) as unknown as ImageEntry;

  async function mount(): Promise<LibGrid> {
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.items = [0, 1, 2].map((n): GridItem => ({ kind: "image", key: `img-${n}`, image: image(n) }));
    document.body.append(grid);
    await grid.updateComplete;
    return grid;
  }

  it("reads no title width when only the choice changes", async () => {
    const grid = await mount();
    expect(widthReads).toBeGreaterThan(0);
    const before = widthReads;
    grid.selected = new Set(["img-0"]);
    await grid.updateComplete;
    grid.selecting = true;
    await grid.updateComplete;
    expect(widthReads).toBe(before);
  });

  it("fits again when the columns change", async () => {
    const grid = await mount();
    const before = widthReads;
    grid.narrow = true;
    await grid.updateComplete;
    expect(widthReads).toBeGreaterThan(before);
  });
});
