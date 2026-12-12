// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { shapeOf } from "../src/data/frame-specs";
import { Store, storeContext } from "../src/data/store";
import { localName, setLanguage } from "../src/i18n";
import { firstWallPlacements } from "../src/views/wall/wall-first";
import type { AfWallFirst } from "../src/views/wall/wall-first";
import type { AfWallStage } from "../src/views/wall/wall-stage";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  await import("../src/views/wall/wall-first");
  setLanguage("de", "24");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

async function first(fixture: string): Promise<{ el: AfWallFirst; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: fixture as never }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const el = document.createElement("af-wall-first") as AfWallFirst;
  host.append(el);
  document.body.append(host);
  hosts.push(host);
  for (let i = 0; i < 4; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return { el, store };
}

const stage = (el: AfWallFirst): AfWallStage => el.shadowRoot!.querySelector("af-wall-stage")!;

describe("first wall", () => {
  it("previews the real frames on exactly the positions the wall is created with", async () => {
    const { el, store } = await first("wallNone");
    const bg = store.state.backgrounds.find((b) => b.id === "wand-sideboard")!;
    const ids = store.state.frames.map((f) => f.info.device_id);
    const expected = firstWallPlacements(bg, ids, (id) => shapeOf(store.frame(id)!.info));
    expect(stage(el).placements).toEqual(expected);
    expect(stage(el).background).toBe(bg.url);
    expect(stage(el).interactive).toBe(false);
  });

  it("hangs the frames beside the mirror at mid height, never in the ceiling corners", async () => {
    const { el, store } = await first("wallNone");
    const bg = store.state.backgrounds.find((b) => b.id === "wand-sideboard")!;
    const ceiling = Math.min(...bg.default_slots.map((s) => s.y));
    const placements = stage(el).placements;
    expect(placements).toHaveLength(4);
    for (const p of placements) expect(p.y).toBeGreaterThan(ceiling + 0.05);
  });

  it("shows pictures only: no label bars on the preview, a plain Vorschau tag above it", async () => {
    const { el } = await first("wallNone");
    expect(stage(el).labels).toBe(false);
    expect(stage(el).progress).toBe(false);
    expect(el.shadowRoot!.querySelector(".tag")!.textContent).toBe("Vorschau");
  });

  it("offers the wall photos as a radiogroup and previews the chosen one", async () => {
    const { el, store } = await first("wallNone");
    const group = el.shadowRoot!.querySelector("af-wall-backgrounds")!;
    expect(group.getAttribute("label")).toBe("Wandfoto");
    const other = store.state.backgrounds.find((b) => b.id !== "wand-sideboard")!;
    group.dispatchEvent(new CustomEvent("af-change", { detail: other.id }));
    await el.updateComplete;
    expect(stage(el).background).toBe(other.url);
    expect(el.shadowRoot!.querySelector(".caption")!.textContent).toBe(
      `Vorschau. Deine 4 Rahmen auf „${localName(other.name)}“, jeder mit dem Bild, das er gerade zeigt.`,
    );
  });

  it("creates the place with the chosen photo and hangs the frames as previewed", async () => {
    const { el, store } = await first("wallNone");
    const calls: unknown[][] = [];
    const actions = store.actions as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
    const { createPlace, setPlacements } = actions;
    actions.createPlace = (...a) => (calls.push(["create", ...a]), createPlace!.apply(actions, a));
    actions.setPlacements = (...a) => (calls.push(["place", ...a]), setPlacements!.apply(actions, a));
    (el.shadowRoot!.querySelector("af-button.go") as HTMLElement).click();
    for (let i = 0; i < 6; i += 1) await new Promise((ok) => setTimeout(ok, 0));
    expect(calls[0]).toEqual(["create", "Meine Wand", "wand-sideboard"]);
    expect(calls[1]![2]).toEqual(stage(el).placements);
    expect(store.state.places).toHaveLength(1);
  });

  it("names the new wall in the current language", async () => {
    setLanguage("en", "24");
    try {
      const { el, store } = await first("wallNone");
      const names: unknown[] = [];
      const actions = store.actions as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
      const { createPlace } = actions;
      actions.createPlace = (...a) => (names.push(a[0]), createPlace!.apply(actions, a));
      (el.shadowRoot!.querySelector("af-button.go") as HTMLElement).click();
      for (let i = 0; i < 6; i += 1) await new Promise((ok) => setTimeout(ok, 0));
      expect(names[0]).toBe("My wall");
    } finally {
      setLanguage("de", "24");
    }
  });

  it("shows the own photo tile to an admin only", async () => {
    const admin = await first("wallNone");
    expect(admin.el.shadowRoot!.querySelector("af-wall-backgrounds")?.hasAttribute("manage")).toBe(true);
    expect(admin.el.shadowRoot!.querySelector("af-button.go")).not.toBeNull();
    const member = await first("wallNoneNonAdmin");
    expect(member.el.shadowRoot!.querySelector("af-wall-backgrounds")?.hasAttribute("manage")).toBe(false);
    expect(member.el.shadowRoot!.querySelector("af-button.go")).toBeNull();
  });
});
