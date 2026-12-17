// @vitest-environment happy-dom
/**
 * The library tray is one stop in the tab order however many pictures it has loaded: the arrow keys move between the
 * pictures, so a keyboard user passes the whole list with one Tab.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { AfFramesTray } from "../src/views/frames/frames-tray";
import "../src/views/frames/frames-tray";
import { tileMove } from "../src/views/frames/tray-roving";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

async function tray(): Promise<AfFramesTray> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const el = document.createElement("af-frames-tray") as AfFramesTray;
  el.setAttribute("base-path", "/af");
  host.append(el);
  for (let i = 0; i < 8; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return el;
}

const tiles = (el: AfFramesTray): HTMLElement[] => [...el.shadowRoot!.querySelectorAll<HTMLElement>("af-thumb.tile")];
const enlarges = (el: AfFramesTray): HTMLElement[] => [...el.shadowRoot!.querySelectorAll<HTMLElement>(".enlarge")];
const stops = (el: AfFramesTray): HTMLElement[] => [...tiles(el).filter((t) => t.tabIndex === 0), ...enlarges(el).filter((b) => !b.hasAttribute("no-tab"))];
const key = (target: HTMLElement, k: string): void => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, composed: true, cancelable: true }));
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the tray as one tab stop", () => {
  it("only the first picture and its enlarge button are tab stops", async () => {
    const el = await tray();
    expect(tiles(el).length).toBeGreaterThan(3);
    expect(stops(el)).toEqual([tiles(el)[0], enlarges(el)[0]]);
    expect(enlarges(el)[1]!.shadowRoot!.querySelector("button")!.getAttribute("tabindex")).toBe("-1");
  });

  it("the arrow keys move the focus and the stop to the next picture", async () => {
    const el = await tray();
    tiles(el)[0]!.focus();
    key(tiles(el)[0]!, "ArrowRight");
    expect(el.shadowRoot!.activeElement).toBe(tiles(el)[1]);
    await el.updateComplete;
    expect(stops(el)).toEqual([tiles(el)[1], enlarges(el)[1]]);
    key(tiles(el)[1]!, "End");
    expect(el.shadowRoot!.activeElement).toBe(tiles(el).at(-1));
    key(tiles(el).at(-1)!, "Home");
    expect(el.shadowRoot!.activeElement).toBe(tiles(el)[0]);
  });

  it("a key with a modifier, or one it does not know, is left to the page", async () => {
    const el = await tray();
    tiles(el)[0]!.focus();
    const event = new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true, composed: true, cancelable: true });
    tiles(el)[0]!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(el.shadowRoot!.activeElement).toBe(tiles(el)[0]);
  });
});

describe("tileMove in a wrapped grid", () => {
  const box = (left: number, top: number) => ({ left, top, width: 10 });
  const grid = [box(0, 0), box(20, 0), box(40, 0), box(0, 20), box(20, 20)];

  it("goes one cell sideways, a row up or down to the nearest cell, to the ends", () => {
    expect(tileMove("ArrowRight", grid, 0)).toBe(1);
    expect(tileMove("ArrowLeft", grid, 0)).toBe(0);
    expect(tileMove("ArrowDown", grid, 1)).toBe(4);
    expect(tileMove("ArrowDown", grid, 2)).toBe(4);
    expect(tileMove("ArrowUp", grid, 4)).toBe(1);
    expect(tileMove("ArrowUp", grid, 1)).toBe(1);
    expect(tileMove("End", grid, 0)).toBe(4);
    expect(tileMove("a", grid, 0)).toBe(-1);
  });
});
