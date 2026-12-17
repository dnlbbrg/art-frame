// @vitest-environment happy-dom
/**
 * The tray under the wall (wide and medium): the strip gets the room the "Für" column does not need, the send column
 * keeps the button where it is, and a lost connection puts its sentence under the button at the hint's width instead of
 * squeezing the strip. The shots of the lab (e11 and the wall at 768 px) show the boxes.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage, t } from "../src/i18n";
import type { AfWallPicker } from "../src/views/wall/wall-picker";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 2000 });
  await import("../src/views/wall/wall-picker");
  setLanguage("de", "24");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

async function mount(connected: boolean): Promise<AfWallPicker> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  store.setConnected(connected);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const picker = document.createElement("af-wall-picker") as AfWallPicker;
  picker.frameId = store.state.frames[0]!.info.device_id;
  host.append(picker);
  document.body.append(host);
  hosts.push(host);
  for (let i = 0; i < 20 && !picker.shadowRoot?.querySelector("af-thumb.tile"); i++) {
    await picker.updateComplete;
    await new Promise((r) => setTimeout(r, 10));
  }
  await picker.updateComplete;
  return picker;
}

const css = (picker: AfWallPicker): string =>
  [(picker.constructor as typeof AfWallPicker).styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join(" ")
    .replace(/\s+/g, " ");

describe("the tray columns", () => {
  it("takes the room for the strip from the 'Für' column, which is a quarter of the tray between its two limits", async () => {
    const picker = await mount(true);
    expect(css(picker)).toMatch(/\.tray \{[^}]*grid-template-columns: clamp\(var\(--af-tile-min\), 26%, var\(--af-tile-max\)\) minmax\(var\(--af-tile-max\), 1fr\) auto/);
  });

  it("holds the button in one place whatever stands under it", async () => {
    const picker = await mount(true);
    expect(css(picker)).toMatch(/\.send \{[^}]*min-height: calc\(var\(--af-control-h\) \+ var\(--af-space-2\) \+ var\(--af-space-10\) \+ var\(--af-space-1\)\)/);
  });
});

describe("a lost connection in the tray", () => {
  it("shows its sentence as a notice under the button, at the width of the hint and without a padding of its own", async () => {
    const picker = await mount(false);
    const notice = picker.shadowRoot!.querySelector(".send af-notice");
    expect(notice, "the notice stands in the send column").not.toBeNull();
    expect(notice!.getAttribute("text")).toBe(t("wall.sendDisabledLost"));
    expect(css(picker)).toMatch(/\.send af-notice \{[^}]*max-width: var\(--af-tooltip-max\)[^}]*padding: 0/);
  });

  it("is short enough for two lines at that width", () => {
    expect(t("wall.sendDisabledLost").length).toBeLessThanOrEqual(56);
    setLanguage("en", "24");
    expect(t("wall.sendDisabledLost").length).toBeLessThanOrEqual(56);
    setLanguage("de", "24");
  });

  it("shows the usual hint while the connection stands", async () => {
    const picker = await mount(true);
    expect(picker.shadowRoot!.querySelector(".send af-notice")).toBeNull();
    expect(picker.shadowRoot!.querySelector(".send .why"), "the reason or the drag hint stays a plain line").not.toBeNull();
  });
});
