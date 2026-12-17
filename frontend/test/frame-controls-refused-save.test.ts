// @vitest-environment happy-dom
/**
 * A refused save leaves every control of the frame on what is saved, so the same choice can be made again:
 * orientation, upside down and background in the settings sheet, orientation, size and frame colour on the page.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfFrameSettings } from "../src/views/frames/frame-settings";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-settings";

const UPDATE = "artframe_studio/frame/update";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

async function start(): Promise<{ store: Store; host: HTMLElement; updates: Record<string, unknown>[]; id: string }> {
  setLanguage("de", "24");
  const mock = createMockTransport({ delayScale: 0 });
  const updates: Record<string, unknown>[] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === UPDATE) {
        updates.push(payload as Record<string, unknown>);
        throw new Error("refused");
      }
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  return { store, host, updates, id: store.state.frames.find((f) => f.info.capabilities.upload === "supported")!.info.device_id };
}

type Segmented = HTMLElement & { value: string; updateComplete: Promise<unknown> };
const option = (seg: Segmented, id: string): HTMLButtonElement => {
  const buttons = [...seg.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")];
  return buttons.find((b) => b.textContent?.trim() === id)!;
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20));

describe("settings sheet after a refused save", () => {
  async function sheet(): Promise<{ el: AfFrameSettings; updates: Record<string, unknown>[]; id: string }> {
    const { host, updates, id } = await start();
    const el = document.createElement("af-frame-settings") as AfFrameSettings;
    Object.assign(el, { deviceId: id, open: true });
    host.append(el);
    await el.updateComplete;
    return { el, updates, id };
  }

  it("puts the orientation back and sends the same choice again", async () => {
    const { el, updates } = await sheet();
    const seg = el.shadowRoot!.querySelectorAll<Segmented>("af-segmented")[0]!;
    const stored = seg.value;
    const other = stored === "portrait" ? "Querformat" : "Hochformat";
    option(seg, other).click();
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    await settle();
    await el.updateComplete;
    expect(seg.value).toBe(stored);
    option(seg, other).click();
    await vi.waitFor(() => expect(updates).toHaveLength(2));
  });

  it("puts the background back", async () => {
    const { el, updates } = await sheet();
    const seg = el.shadowRoot!.querySelectorAll<Segmented>("af-segmented")[1]!;
    const stored = seg.value;
    option(seg, stored === "white" ? "Schwarz" : "Weiß").click();
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    await settle();
    await el.updateComplete;
    expect(seg.value).toBe(stored);
  });

  it("puts the upside down switch back", async () => {
    const { el, updates } = await sheet();
    const sw = el.shadowRoot!.querySelector("af-switch") as HTMLElement & { checked: boolean };
    const stored = sw.checked;
    sw.dispatchEvent(new CustomEvent("af-change", { detail: !stored, bubbles: true, composed: true }));
    sw.checked = !stored;
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    await settle();
    await el.updateComplete;
    expect(sw.checked).toBe(stored);
  });
});

describe("frame page after a refused save", () => {
  async function page(): Promise<{ el: AfFrameDetail; updates: Record<string, unknown>[] }> {
    const { host, updates, id } = await start();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = id;
    host.append(el);
    await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
    await el.updateComplete;
    return { el, updates };
  }

  it("puts the orientation back and sends the same choice again", async () => {
    const { el, updates } = await page();
    const seg = [...el.shadowRoot!.querySelectorAll<Segmented>("af-segmented")].find((s) => s.getAttribute("label") === "Ausrichtung")!;
    const stored = seg.value;
    const other = stored === "portrait" ? "Querformat" : "Hochformat";
    option(seg, other).click();
    await vi.waitFor(() => expect(updates).toHaveLength(1));
    await settle();
    await el.updateComplete;
    expect(seg.value).toBe(stored);
    option(seg, other).click();
    await vi.waitFor(() => expect(updates).toHaveLength(2));
  });

  it("puts the size and the frame colour back", async () => {
    const { el, updates } = await page();
    const physical = el.shadowRoot!.querySelector("af-frame-physical")!;
    const [size, color] = [...physical.shadowRoot!.querySelectorAll<Segmented>("af-segmented")] as [Segmented, Segmented];
    let sent = 0;
    for (const seg of [size, color]) {
      const stored = seg.value;
      const other = (): HTMLButtonElement => [...seg.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-checked") === "false")!;
      const wanted = other().textContent;
      other().click();
      await vi.waitFor(() => expect(updates).toHaveLength(sent + 1));
      await settle();
      await el.updateComplete;
      await (physical as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      expect(seg.value).toBe(stored);
      // the same choice again is sent again, it does not count as already chosen
      [...seg.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === wanted)!.click();
      sent += 2;
      await vi.waitFor(() => expect(updates).toHaveLength(sent));
      await settle();
    }
  });
});
