// @vitest-environment happy-dom
/**
 * The pause item of a frame's more menu: admins only, never for a slideshow that is set to "Aus", and a wall's
 * slideshow names the wall, because pausing it stops every frame on that wall.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { buildFixture } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import { pausableRotation } from "../src/views/frames/pause-rotation";
import "../src/views/frames/frame-detail";

const ENABLE = "artframe_studio/rotation/enable";
// AA0000000003 follows the wall Wohnzimmer (rot-1), AA0000000001 has its own slideshow (rot-2, paused)
const WALL_FRAME = "AA0000000003";
const OWN_FRAME = "AA0000000001";

const { places, rotations } = buildFixture("default", Date.parse("2026-12-10T15:00:00")).bootstrap;

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("pausableRotation", () => {
  it("offers a frame's own slideshow without a wall and a wall's slideshow with its name", () => {
    expect(pausableRotation(OWN_FRAME, places, rotations, true)).toMatchObject({ rotation: { id: "rot-2" }, wall: null });
    expect(pausableRotation(WALL_FRAME, places, rotations, true)).toMatchObject({ rotation: { id: "rot-1" }, wall: "Wohnzimmer" });
  });

  it("offers nothing to a non-admin, for a static setting or for a frame without one", () => {
    expect(pausableRotation(WALL_FRAME, places, rotations, false)).toBeNull();
    expect(
      pausableRotation(
        WALL_FRAME,
        places,
        rotations.map((r) => ({ ...r, mode: "static" as const })),
        true,
      ),
    ).toBeNull();
    expect(pausableRotation("AA0000000004", places, [], true)).toBeNull();
  });
});

describe("pause item of the frame menu", () => {
  async function page(id: string, admin = true): Promise<{ el: AfFrameDetail; store: Store; enables: unknown[] }> {
    const mock = createMockTransport({ delayScale: 0 });
    const enables: unknown[] = [];
    const transport: Transport = {
      ...mock,
      call: (async (type: string, payload: unknown) => {
        if (type === ENABLE) enables.push(payload);
        return mock.call(type as never, payload as never);
      }) as Transport["call"],
    };
    const store = new Store();
    await store.start(transport);
    store.state = { ...store.state, isAdmin: admin };
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = id;
    host.append(el);
    await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
    await el.updateComplete;
    return { el, store, enables };
  }
  const menu = (el: AfFrameDetail): (HTMLElement & { items: { id: string; label: string }[] }) | null => el.shadowRoot!.querySelector("af-menu");
  const choose = async (el: AfFrameDetail, id: string): Promise<void> => {
    menu(el)!.dispatchEvent(new CustomEvent("af-select", { detail: { id }, bubbles: true, composed: true }));
    await new Promise((r) => setTimeout(r, 0));
    await el.updateComplete;
  };

  it("names the wall when the frame follows one", async () => {
    const { el } = await page(WALL_FRAME);
    expect(menu(el)!.items.find((i) => i.id === "rotation")?.label).toBe("Wand Wohnzimmer pausieren");
  });

  it("keeps the plain label for a frame's own slideshow", async () => {
    const { el } = await page(OWN_FRAME);
    expect(menu(el)!.items.find((i) => i.id === "rotation")?.label).toBe("Diashow fortsetzen");
  });

  it("leaves the item out for a non-admin and sends nothing when it is chosen anyway", async () => {
    const { el, enables } = await page(WALL_FRAME, false);
    expect(menu(el)!.items.some((i) => i.id === "rotation")).toBe(false);
    await choose(el, "rotation");
    expect(enables).toEqual([]);
  });

  it("leaves the item out for a frame set to Aus", async () => {
    const { el, store } = await page(WALL_FRAME);
    store.state = { ...store.state, rotations: store.state.rotations.map((r) => ({ ...r, mode: "static" as const })) };
    await vi.waitFor(() => expect(menu(el)!.items.some((i) => i.id === "rotation")).toBe(false));
  });
});
