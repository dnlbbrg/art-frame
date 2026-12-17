// @vitest-environment happy-dom
/** Frames: every option of the frame settings sheet writes its field, on a frame hung upside down. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameSettings } from "../src/views/frames/frame-settings";
import "../src/views/frames/frame-settings";

const UPDATE = "artframe_studio/frame/update";
// QA0000000004: Gen 2, 7.1 in, other frame, mounting 90 (landscape, upside down), in the room "bibliothek"
const ID = "QA0000000004";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

async function sheet(): Promise<{ el: AfFrameSettings; store: Store; updates: unknown[] }> {
  setLanguage("de", "24");
  const mock = createMockTransport({ delayScale: 0, fixture: "framescoverage" });
  const updates: unknown[] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === UPDATE) updates.push(payload);
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  const el = document.createElement("af-frame-settings") as AfFrameSettings;
  Object.assign(el, { deviceId: ID, open: true });
  host.append(el);
  await el.updateComplete;
  return { el, store, updates };
}

const fire = (el: Element | null | undefined, type: string, detail?: unknown): void => {
  el?.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
};

describe("frame settings on a frame hung upside down", () => {
  it("shows the current state: room, landscape, upside down", async () => {
    const { el } = await sheet();
    const root = el.shadowRoot!;
    expect(root.querySelector("af-list-item[selected]")?.textContent?.trim()).toBe("Bibliothek");
    const segs = [...root.querySelectorAll("af-segmented")];
    expect((segs[0] as unknown as { value: string }).value).toBe("landscape");
    expect(root.querySelector("af-switch")?.hasAttribute("checked")).toBe(true);
  });

  it("writes room, orientation, upside down, border and background, and a trimmed name", async () => {
    const { el, store, updates } = await sheet();
    const root = el.shadowRoot!;
    const rows = [...root.querySelectorAll("af-list-item")];
    fire(
      rows.find((r) => r.textContent?.trim() === "Kein Raum"),
      "af-activate",
    );
    await vi.waitFor(() => expect(updates).toContainEqual({ device_id: ID, area_id: null }));
    fire(root.querySelector("af-switch"), "af-change", false);
    await vi.waitFor(() => expect(updates).toContainEqual({ device_id: ID, mounting: 270 }));
    fire(root.querySelectorAll("af-segmented")[0], "af-change", "portrait");
    await vi.waitFor(() => expect(updates).toContainEqual({ device_id: ID, orientation: "portrait" }));
    fire(root.querySelectorAll("af-segmented")[1], "af-change", "white");
    await vi.waitFor(() => expect(updates).toContainEqual({ device_id: ID, contain_background: "white" }));
    fire(root.querySelector("af-slider"), "af-input", 8);
    fire(root.querySelector("af-field"), "af-input", "  Lesenische  ");
    await vi.waitFor(() => expect(updates).toContainEqual({ device_id: ID, mat_percent: 8, name: "Lesenische" }), { timeout: 2000 });
    expect(store.frame(ID)?.info.mounting).toBe(0);
  });

  it("an emptied name saves nothing", async () => {
    const { el, updates } = await sheet();
    fire(el.shadowRoot!.querySelector("af-field"), "af-input", "   ");
    await new Promise((r) => setTimeout(r, 600));
    expect(updates.filter((u) => "name" in (u as object))).toEqual([]);
  });

  it("a name emptied after typing sends no earlier keystroke", async () => {
    const { el, updates } = await sheet();
    const field = el.shadowRoot!.querySelector("af-field");
    fire(field, "af-input", "L");
    fire(field, "af-input", "");
    await new Promise((r) => setTimeout(r, 700));
    expect(updates).toEqual([]);
  });

  it("a name emptied after typing still sends a pending border change", async () => {
    const { el, updates } = await sheet();
    const root = el.shadowRoot!;
    fire(root.querySelector("af-field"), "af-input", "L");
    fire(root.querySelector("af-slider"), "af-input", 8);
    fire(root.querySelector("af-field"), "af-input", "");
    await vi.waitFor(() => expect(updates).toEqual([{ device_id: ID, mat_percent: 8 }]), { timeout: 2000 });
  });

  it("closing with a name emptied after typing sends nothing", async () => {
    const { el, updates } = await sheet();
    const field = el.shadowRoot!.querySelector("af-field");
    fire(field, "af-input", "L");
    fire(field, "af-input", "");
    fire(el.shadowRoot!.querySelector("af-sheet"), "af-close");
    await new Promise((r) => setTimeout(r, 700));
    expect(updates).toEqual([]);
  });
});
