// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { PHOTO_ASPECT } from "../src/views/wall/geometry";
import { resetPreload } from "../src/views/wall/preload";
import type { AfWallStage } from "../src/views/wall/wall-stage";

/** Resize callbacks of the mounted stages: the test plays the browser and reports the box size. */
const observers: (() => void)[] = [];

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    constructor(cb: () => void) {
      observers.push(cb);
    }
    observe(): void {}
    disconnect(): void {}
  };
  await import("../src/views/wall/wall-stage");
});

afterEach(() => {
  document.body.innerHTML = "";
  observers.length = 0;
  resetPreload();
});

/** A filling stage in a box of the given size (the wall view's free room between bars and tray). */
async function mount(width: number, height: number, editing = false): Promise<AfWallStage> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  const stage = document.createElement("af-wall-stage") as AfWallStage;
  stage.fill = true;
  stage.editing = editing;
  stage.background = "wall.jpg";
  host.append(stage);
  document.body.append(host);
  await stage.updateComplete;
  const fit = stage.shadowRoot!.querySelector(".fit") as HTMLElement;
  fit.getBoundingClientRect = () => ({ width, height, left: 0, top: 0, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  for (const cb of observers) cb();
  await stage.updateComplete;
  return stage;
}

const photo = (stage: AfWallStage): HTMLElement => stage.shadowRoot!.querySelector(".photo") as HTMLElement;

describe("wide wall stage", () => {
  it("fills a box wider than the photo from edge to edge: the window takes the box's aspect and crops top and bottom", async () => {
    const stage = await mount(2496, 1112);
    expect(Number(stage.style.getPropertyValue("--aspect"))).toBeCloseTo(2496 / 1112, 4);
    expect(photo(stage).style.left).toBe("0.0000%");
    expect(photo(stage).style.width).toBe("100.0000%");
    expect(parseFloat(photo(stage).style.height)).toBeGreaterThan(100);
  });

  it("shows the whole photo while editing and in a box no wider than the photo", async () => {
    for (const stage of [await mount(2496, 1112, true), await mount(768, 700)]) {
      expect(Number(stage.style.getPropertyValue("--aspect"))).toBeCloseTo(PHOTO_ASPECT, 4);
      expect(photo(stage).style.height).toBe("100.0000%");
    }
  });
});
