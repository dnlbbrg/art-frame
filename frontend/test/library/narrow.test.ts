// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { mobileView } from "../../src/views/mobile/registry";
import type { LibGrid } from "../../src/views/library/lib-grid";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  await import("../../src/views/library/lib-grid");
});
afterEach(() => document.body.replaceChildren());

describe("narrow library", () => {
  it("is the library view itself, not a parallel mobile screen", () => {
    expect(mobileView("library")).toBeUndefined();
  });
});

const sized = (n: number, width: number, height: number): ImageEntry =>
  ({ id: `img-${n}`, title: `Bild ${n}`, albums: [], focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", trashed_at: null, thumb_url: "", width, height }) as unknown as ImageEntry;

describe("panoramas on the phone", () => {
  it("draws a panorama alone in its row and the pictures around it three or fewer per row", async () => {
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.narrow = true;
    grid.items = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({ kind: "image", key: `img-${n}`, image: n === 3 ? sized(n, 2400, 1000) : sized(n, 1200, 1600) }));
    document.body.append(grid);
    await grid.updateComplete;
    const rows = [...grid.shadowRoot!.querySelectorAll<HTMLElement>(".row")].map((r) => [...r.querySelectorAll<HTMLElement>(".cell")].map((c) => c.dataset.key));
    expect(rows.find((r) => r.includes("img-3"))).toEqual(["img-3"]);
    expect(Math.max(...rows.map((r) => r.length))).toBeLessThanOrEqual(3);
    expect(rows.some((r) => r.length === 3)).toBe(true);
    expect(rows.flat().sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((n) => `img-${n}`).sort());
  });

  it("shows no captions and a 2 px gap between cells", async () => {
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.narrow = true;
    grid.items = [0, 1, 2].map((n) => ({ kind: "image", key: `img-${n}`, image: sized(n, 1200, 1600) }));
    document.body.append(grid);
    await grid.updateComplete;
    const surface = grid.shadowRoot!.querySelector<HTMLElement>(".surface")!;
    expect(surface.style.getPropertyValue("--gap")).toBe("2px");
    expect(surface.style.getPropertyValue("--caption-h")).toBe("0px");
  });
});
