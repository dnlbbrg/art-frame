// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import type { AfWallPicker } from "../src/views/wall/wall-picker";

/** The wall strip's tile shapes: a chosen frame's crop, else each picture's own shape (a landscape picture stays landscape). */

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  // happy-dom lays nothing out: the strip measures 2000 px so its virtual window draws more than the buffer
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 2000 });
  await import("../src/views/wall/wall-picker");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

async function mount(frameId: string, orientation: "portrait" | "landscape" = "portrait"): Promise<{ picker: AfWallPicker; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const picker = document.createElement("af-wall-picker") as AfWallPicker;
  picker.frameId = frameId;
  picker.orientation = orientation;
  host.append(picker);
  document.body.append(host);
  hosts.push(host);
  for (let i = 0; i < 40 && !picker.shadowRoot?.querySelector("af-thumb.tile"); i++) {
    await picker.updateComplete;
    await new Promise((r) => setTimeout(r, 10));
  }
  await picker.updateComplete;
  return { picker, store };
}

/** Each drawn tile's image id and its ratio attribute. */
function tiles(picker: AfWallPicker): { id: string; ratio: number }[] {
  return [...picker.shadowRoot!.querySelectorAll("af-thumb.tile")].map((t) => ({
    id: (t as unknown as { image: { id: string } }).image.id,
    ratio: Number(t.getAttribute("ratio")),
  }));
}

describe("wall strip tile shapes", () => {
  it("without a chosen frame shows every picture in its own shape, never all portrait", async () => {
    const { picker, store } = await mount("");
    const drawn = tiles(picker);
    expect(drawn.length).toBeGreaterThan(1);
    const images = new Map((store.library({ view: "all" })?.images ?? []).map((i) => [i.id, i]));
    for (const tile of drawn) {
      const img = images.get(tile.id)!;
      const own = img.width && img.height ? Math.min(16 / 9, Math.max(2 / 3, img.width / img.height)) : 3 / 4;
      expect(tile.ratio, tile.id).toBeCloseTo(own, 3);
    }
    // the fixture holds landscape pictures: at least one tile is wider than tall
    expect(drawn.some((t) => t.ratio > 1)).toBe(true);
  });

  it("with a chosen frame shows its crop on every tile", async () => {
    const { store } = await mount("");
    const frame = store.state.frames[0]!.info.device_id;
    const portrait = (await mount(frame, "portrait")).picker;
    expect(tiles(portrait).every((t) => Math.abs(t.ratio - 3 / 4) < 1e-6)).toBe(true);
    const landscape = (await mount(frame, "landscape")).picker;
    expect(tiles(landscape).every((t) => Math.abs(t.ratio - 4 / 3) < 1e-6)).toBe(true);
  });
});
