// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import type { LibGrid } from "../../src/views/library/lib-grid";
import "../../src/views/library/strings";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/lib-grid");
});
afterEach(() => document.body.replaceChildren());

const image = (n: number): ImageEntry =>
  ({
    id: `img-${n}`,
    title: `Bild ${n}`,
    albums: [],
    focal: [0.5, 0.5],
    created_at: "2026-01-01T00:00:00Z",
    trashed_at: "2026-12-10T11:00:00Z",
    thumb_url: "",
    width: 1200,
    height: 1600,
    protected: true,
  }) as unknown as ImageEntry;

async function chipText(narrow: boolean): Promise<string> {
  const grid = document.createElement("lib-grid") as LibGrid;
  grid.narrow = narrow;
  grid.trash = true;
  grid.items = [{ kind: "image", key: "img-1", image: image(1) }];
  grid.chips = new Map([["img-1", { text: "Noch 29 Tage", short: "29 Tage", hint: "Noch 29 Tage" }]]);
  document.body.append(grid);
  await grid.updateComplete;
  return grid.shadowRoot!.querySelector(".chip.frame .name")!.textContent!;
}

describe("the day count on a trash tile", () => {
  it("is the short count on a phone, where the tile is too narrow for the words and the lock (wide tiles keep the words, see the geometry lab)", async () => {
    expect(await chipText(true)).toBe("29 Tage");
  });

  it("says the words in full as the tile's title, so the short count loses nothing", async () => {
    await chipText(true);
    const grid = document.body.querySelector("lib-grid")!;
    expect(grid.shadowRoot!.querySelector(".chip.frame")!.getAttribute("title")).toBe("Noch 29 Tage");
  });
});
