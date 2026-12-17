// @vitest-environment happy-dom
import { html, render } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import { dupeStyles, renderDupeGroup } from "../../src/views/library/lib-dupes";
import "../../src/views/library/strings";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

const image = (id: string, over: Partial<ImageEntry> = {}): ImageEntry =>
  ({ id, title: `Bild ${id}`, width: 4000, height: 3000, source: "upload", adjustments: {}, focal: [0.5, 0.5], thumb_url: "", image_url: "", avg_color: "#888888", ...over }) as ImageEntry;

function mount(group: Parameters<typeof renderDupeGroup>[0], options: Parameters<typeof renderDupeGroup>[1] = {}): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  render(renderDupeGroup(group, options), host);
  return host;
}

describe("a group of duplicates", () => {
  it("is a labelled group of tiles with the keeper first", () => {
    const host = mount({ keeper: image("a"), others: [image("b"), image("c")] });
    const group = host.querySelector("[role=group]")!;
    expect(group.getAttribute("aria-label")).toBe("„Bild a“ und 2 weitere Fassungen");
    const tiles = [...group.querySelectorAll("af-thumb")];
    expect(tiles.map((t) => t.getAttribute("label"))).toEqual(["Bild a", "Bild b", "Bild c"]);
    expect(tiles.map((t) => t.getAttribute("ratio"))).toEqual(["3/4", "3/4", "3/4"]);
    expect(tiles.map((t) => t.querySelector("af-chip")!.textContent)).toEqual(["Bleibt", "In den Papierkorb", "In den Papierkorb"]);
    expect(tiles.some((t) => t.hasAttribute("selectable"))).toBe(false);
  });

  it("shows the size of each version, and where a frame copy and an edited picture come from", () => {
    const host = mount({
      keeper: image("a", { width: 4032, height: 3024 }),
      others: [image("b", { width: 1600, height: 1200, source: "frame_import" }), image("c", { adjustments: { exposure: 0.2 } }), image("d", { focal: [0.3, 0.5], source: "frame_import" })],
    });
    const meta = [...host.querySelectorAll("[slot=meta]")].map((m) => m.textContent);
    expect(meta).toEqual(["4032 × 3024", "1600 × 1200, vom Rahmen gesichert", "4000 × 3000, bearbeitet", "4000 × 3000, vom Rahmen gesichert, bearbeitet"]);
  });

  it("names a picture without a title as untitled", () => {
    const host = mount({ keeper: image("a", { title: null }), others: [image("b")] });
    expect(host.querySelector("[slot=caption]")!.textContent).toBe("Bild ohne Titel");
  });

  it("puts two equal columns on a narrow panel and holds the actions under the tiles", () => {
    const host = mount({ keeper: image("a"), others: [image("b")] }, { narrow: true, actions: html`<button>Nicht zusammenführen</button>` });
    expect(host.querySelector(".group")!.classList.contains("narrow")).toBe(true);
    expect(host.querySelector(".actions button")!.textContent).toBe("Nicht zusammenführen");
    expect(dupeStyles.cssText.replace(/\s+/g, " ")).toMatch(/\.group\.narrow \.versions \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  });

  it("has no action row without actions", () => {
    expect(mount({ keeper: image("a"), others: [image("b")] }).querySelector(".actions")).toBeNull();
  });
});
