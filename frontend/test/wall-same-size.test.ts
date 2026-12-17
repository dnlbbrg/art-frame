// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import type { AfViewWall } from "../src/views/wall/wall-view";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  await import("../src/views/wall/wall-view");
  await import("../src/components/af-segmented-nav");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  setLanguage("de", "24");
  for (const h of hosts.splice(0)) h.remove();
});

async function wall(fixture: string, size: PanelSize, admin = true): Promise<AfViewWall> {
  setLanguage("de", "24");
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  (store.state as { isAdmin: boolean }).isAdmin = admin;
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  document.body.append(host);
  hosts.push(host);
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  for (let i = 0; i < 4; i += 1) {
    await view.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return view;
}

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join(" ")
    .replace(/\s+/g, " ");

describe("the wall photo keeps its size in every state", () => {
  for (const size of ["wide", "narrow"] as const) {
    it(`${size}: an empty wall puts its statement in the tray slot, never in the stage column`, async () => {
      const root = (await wall("wallBare", size)).shadowRoot!;
      expect(root.querySelector(".stage-area .empty-wrap, .stage-area .place-empty")).toBeNull();
      expect(root.querySelector(".empty-wrap")).toBeNull();
      const bar = root.querySelector(".place-empty")!;
      expect(bar.querySelector("strong")!.textContent).toBe("Noch kein Rahmen an dieser Wand");
      expect(bar.querySelector("span")!.textContent).toMatch(/^Setze einen deiner Rahmen/);
      expect(bar.querySelector("af-button")!.textContent!.trim()).toBe("Rahmen platzieren");
      if (size === "wide") expect(root.querySelector("af-wall-picker")).toBeNull();
    });

    it(`${size}: no button for a non-admin`, async () => {
      const bar = (await wall("wallBare", size, false)).shadowRoot!.querySelector(".place-empty")!;
      expect(bar.querySelector("strong")).not.toBeNull();
      expect(bar.querySelector("af-button")).toBeNull();
    });
  }

  it("a wall with frames shows the tray and no statement bar", async () => {
    const root = (await wall("default", "wide")).shadowRoot!;
    expect(root.querySelector(".place-empty")).toBeNull();
    expect(root.querySelector("af-wall-picker")).not.toBeNull();
  });

  it("no stage rule depends on an empty statement under the photo", async () => {
    const { AfViewWall } = await import("../src/views/wall/wall-view");
    const css = cssOf(AfViewWall.styles);
    expect(css).not.toMatch(/stage-area:has\(> \.empty-wrap\)/);
    expect(css).not.toMatch(/\.stage-area[^{]*\.empty-wrap/);
  });
});

describe("the tab focus ring", () => {
  it("encloses the label and the count of a tab", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.items = [{ id: "all", label: "Alle Rahmen", href: "/all", count: 4 }];
    nav.value = "all";
    document.body.append(nav);
    hosts.push(nav);
    await nav.updateComplete;
    const face = nav.shadowRoot!.querySelector("button .face")!;
    expect(face.querySelector(".label")).not.toBeNull();
    expect(face.querySelector(".count")!.textContent).toBe("4");
    const css = cssOf((nav.constructor as typeof AfSegmentedNav).styles);
    expect(css).toMatch(/button:focus-visible \.face \{[^}]*outline: var\(--af-rule-w\) solid var\(--af-focus\)/);
    // the label alone no longer carries the ring in tabs mode
    expect(css).not.toMatch(/(^|[,}] ?)button:focus-visible \.label/);
  });
});
