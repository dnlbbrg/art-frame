// @vitest-environment happy-dom
/**
 * The battery forecast follows every poll, not only a changed level: a frame that was charged keeps reporting
 * 100 %, and the poll that confirms the charge has to replace the forecast built on the unconfirmed reading.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { showsBattery } from "../src/views/frames/logic";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frames-view";

const RUNTIME = "artframe_studio/battery_runtime";

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

async function start(): Promise<{ store: Store; host: HTMLElement; reads: () => number; id: string }> {
  const mock = createMockTransport({ delayScale: 0 });
  let reads = 0;
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === RUNTIME) reads += 1;
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host, reads: () => reads, id: store.state.frames.find(showsBattery)!.info.device_id };
}

/** The next poll: the same level, a later observation. */
function poll(store: Store, id: string, at: string): void {
  store.state = { ...store.state, frames: store.state.frames.map((f) => (f.info.device_id === id && f.status ? { ...f, status: { ...f.status, battery: 100, observed_at: at } } : f)) };
}

describe("battery forecast on a poll that keeps the level", () => {
  it("reads it again on the frame page", async () => {
    const { store, host, reads, id } = await start();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = id;
    host.append(el);
    poll(store, id, "2026-12-10T10:00:00Z");
    await el.updateComplete;
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(0));
    const before = reads();
    poll(store, id, "2026-12-10T10:30:00Z");
    await vi.waitFor(() => expect(reads()).toBe(before + 1));
  });

  it("reads it again on the frames page", async () => {
    const { store, host, reads, id } = await start();
    const el = document.createElement("af-view-frames") as AfViewFrames;
    Object.assign(el, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    host.append(el);
    poll(store, id, "2026-12-10T10:00:00Z");
    await el.updateComplete;
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(0));
    const before = reads();
    poll(store, id, "2026-12-10T10:30:00Z");
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(before));
  });

  it("does not read again while nothing was polled", async () => {
    const { store, host, reads, id } = await start();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = id;
    host.append(el);
    poll(store, id, "2026-12-10T10:00:00Z");
    await el.updateComplete;
    await vi.waitFor(() => expect(reads()).toBeGreaterThan(0));
    const before = reads();
    poll(store, id, "2026-12-10T10:00:00Z");
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 30));
    expect(reads()).toBe(before);
  });
});
