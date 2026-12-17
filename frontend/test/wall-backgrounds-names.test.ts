// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { AfWallBackgrounds } from "../src/views/wall/wall-panels";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../src/views/wall/wall-view");
});

/** The managed chooser as the background sheet shows it, with the store's walls. */
async function chooser(): Promise<AfWallBackgrounds> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "wallscale" }));
  const div = document.createElement("div");
  new ContextProvider(div, { context: storeContext, initialValue: store });
  new ContextProvider(div, { context: sizeContext, initialValue: "wide" });
  const el = document.createElement("af-wall-backgrounds") as AfWallBackgrounds;
  el.manage = true;
  el.backgrounds = store.state.backgrounds;
  div.append(el);
  document.body.append(div);
  hosts.push(div);
  for (let i = 0; i < 6; i++) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
  return el;
}

describe("names of the wall photo chooser for a screen reader and a voice command", () => {
  it("names the upload tile by the words on it, not by a label of its own", async () => {
    const add = (await chooser()).shadowRoot!.querySelector("af-thumb.add")!;
    expect(add.hasAttribute("aria-label")).toBe(false);
    expect(add.querySelector(".add-face")?.textContent?.trim()).not.toBe("");
    expect(add.querySelector('[slot="caption"]')?.textContent?.trim()).not.toBe("");
  });

  it("keeps every list item of the chooser presentational, the slot for an extra tile included", async () => {
    const items = [...(await chooser()).shadowRoot!.querySelectorAll("ul > li")];
    expect(items.some((li) => li.classList.contains("extra"))).toBe(true);
    expect(items.filter((li) => li.getAttribute("role") !== "none")).toEqual([]);
  });
});
