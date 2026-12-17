// @vitest-environment happy-dom
/**
 * Frame settings: the sheet stays docked while the page switches frames. What was typed goes to the frame it was
 * typed for, the fields then show the new frame, and a closed page still sends what waits.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameSettings } from "../src/views/frames/frame-settings";
import "../src/views/frames/frame-settings";

const UPDATE = "artframe_studio/frame/update";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

async function sheet(fail = false): Promise<{ el: AfFrameSettings; store: Store; updates: { device_id: string }[]; a: string; b: string }> {
  setLanguage("de", "24");
  const mock = createMockTransport({ delayScale: 0 });
  const updates: { device_id: string }[] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === UPDATE) {
        updates.push(payload as { device_id: string });
        if (fail) throw new Error("refused");
      }
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const [a, b] = store.state.frames.map((f) => f.info.device_id) as [string, string];
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  const el = document.createElement("af-frame-settings") as AfFrameSettings;
  Object.assign(el, { deviceId: a, open: true });
  host.append(el);
  await el.updateComplete;
  return { el, store, updates, a, b };
}

const fire = (el: Element | null | undefined, type: string, detail?: unknown): void => {
  el?.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
};
const field = (el: AfFrameSettings): HTMLElement & { value: string } => el.shadowRoot!.querySelector("af-field") as HTMLElement & { value: string };
const slider = (el: AfFrameSettings): HTMLElement & { value: number } => el.shadowRoot!.querySelector("af-slider") as HTMLElement & { value: number };

describe("frame settings while the page switches frames", () => {
  it("sends a typed name and a dragged mat to the frame they were typed for", async () => {
    const { el, updates, a, b } = await sheet();
    fire(field(el), "af-input", "Neuer Name");
    fire(slider(el), "af-input", 7);
    el.deviceId = b;
    await el.updateComplete;
    await vi.waitFor(() => expect(updates).toEqual([{ device_id: a, name: "Neuer Name", mat_percent: 7 }]));
    // the timer that was armed for the old frame does not fire a second write at the new one
    await new Promise((r) => setTimeout(r, 600));
    expect(updates.filter((u) => u.device_id === b)).toEqual([]);
  });

  it("reloads the name and the mat of the new frame instead of keeping the old ones", async () => {
    const { el, store, b } = await sheet();
    fire(field(el), "af-input", "Neuer Name");
    el.deviceId = b;
    await el.updateComplete;
    const info = store.frame(b)!.info;
    expect(field(el).value).toBe(info.name);
    expect(slider(el).value).toBe(info.mat_percent);
    // the next letter renames the new frame from its own name
    fire(field(el), "af-input", `${info.name}x`);
    await vi.waitFor(() => expect(store.frame(b)?.info.name).toBe(`${info.name}x`), { timeout: 2000 });
  });

  it("still sends what waits when the page goes away", async () => {
    const { el, updates, a } = await sheet();
    fire(field(el), "af-input", "Zum Schluss");
    el.remove();
    await vi.waitFor(() => expect(updates).toEqual([{ device_id: a, name: "Zum Schluss" }]));
  });

  it("tells a refusal of the old frame in a toast, not as the new frame's status", async () => {
    const { el, store, b } = await sheet(true);
    fire(field(el), "af-input", "Neuer Name");
    el.deviceId = b;
    await el.updateComplete;
    await vi.waitFor(() => expect(store.state.toasts.at(-1)?.tone).toBe("red"));
    expect(el.shadowRoot!.querySelector(".status")?.textContent?.trim()).toBe("");
  });
});
