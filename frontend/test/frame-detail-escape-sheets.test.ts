// @vitest-environment happy-dom
/** Escape on the frame page: the page goes back, unless a sheet that asks "discard changes?" itself is open. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import "../src/views/frames/frame-detail";

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("Escape on the frame page with a sheet open", () => {
  const open = ["pickerOpen", "settingsOpen", "showsOpen", "deleteOpen"] as const;

  it.each(open)("does not leave the page while %s", async (flag) => {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = store.state.frames[0]!.info.device_id;
    host.append(el);
    await el.updateComplete;
    const go = vi.fn();
    host.addEventListener("af-navigate", ((e: CustomEvent<string>) => go(e.detail)) as EventListener);
    (el as unknown as Record<string, boolean>)[flag] = true;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(go).not.toHaveBeenCalled();
    (el as unknown as Record<string, boolean>)[flag] = false;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(go).toHaveBeenCalledTimes(1);
  });
});
