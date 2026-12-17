// @vitest-environment happy-dom
/** The picture picker and the tray load their list again when another view dropped its cache. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFramePicker } from "../src/views/frames/frame-picker";
import type { AfFramesTray } from "../src/views/frames/frames-tray";
import "../src/views/frames/frame-picker";
import "../src/views/frames/frames-tray";

const LIST = "artframe_studio/library/list";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

async function rig(): Promise<{ store: Store; host: HTMLElement; lists: () => number }> {
  setLanguage("de", "24");
  const mock = createMockTransport({ delayScale: 0 });
  let lists = 0;
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === LIST) lists += 1;
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host, lists: () => lists };
}

async function settle(el: { updateComplete: Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

const trashedId = (store: Store): string => store.state.libraries[Object.keys(store.state.libraries)[0]!]!.images[0]!.id;

describe("the picture picker after its list was dropped", () => {
  async function opened(): Promise<{ el: AfFramePicker; store: Store; lists: () => number }> {
    const r = await rig();
    const el = document.createElement("af-frame-picker") as AfFramePicker;
    el.deviceId = r.store.state.frames[0]!.info.device_id;
    r.host.append(el);
    el.open = true;
    await settle(el);
    return { el, store: r.store, lists: r.lists };
  }
  const tiles = (el: AfFramePicker): number => el.shadowRoot!.querySelectorAll("af-thumb").length;

  it("loads the list again when it opens after a restore", async () => {
    const { el, store, lists } = await opened();
    expect(tiles(el)).toBeGreaterThan(0);
    el.open = false;
    await settle(el);
    await store.actions.restoreImages([trashedId(store)]);
    expect(Object.keys(store.state.libraries)).toEqual([]);
    const before = lists();
    el.open = true;
    await settle(el);
    expect(lists()).toBeGreaterThan(before);
    expect(tiles(el)).toBeGreaterThan(0);
  });

  it("loads the list again when a restore happens while it is open", async () => {
    const { el, store, lists } = await opened();
    const before = lists();
    await store.actions.restoreImages([trashedId(store)]);
    await settle(el);
    expect(lists()).toBeGreaterThan(before);
    expect(tiles(el)).toBeGreaterThan(0);
  });
});

describe("the tray after its list was dropped", () => {
  it("loads the list again when a restore dropped it", async () => {
    const r = await rig();
    const el = document.createElement("af-frames-tray") as AfFramesTray;
    el.setAttribute("layout", "side");
    el.setAttribute("base-path", "/af");
    r.host.append(el);
    await settle(el);
    const tiles = (): number => el.shadowRoot!.querySelectorAll("af-thumb.tile").length;
    expect(tiles()).toBeGreaterThan(0);
    const before = r.lists();
    await r.store.actions.restoreImages([trashedId(r.store)]);
    await settle(el);
    expect(r.lists()).toBeGreaterThan(before);
    expect(tiles()).toBeGreaterThan(0);
  });
});

describe("the picker and the tray with different searches on one page", () => {
  it("settles without loading the lists again and again", async () => {
    const r = await rig();
    const tray = document.createElement("af-frames-tray") as AfFramesTray;
    tray.setAttribute("layout", "side");
    tray.setAttribute("base-path", "/af");
    r.host.append(tray);
    const picker = document.createElement("af-frame-picker") as AfFramePicker;
    picker.deviceId = r.store.state.frames[0]!.info.device_id;
    r.host.append(picker);
    picker.open = true;
    await settle(picker);
    (tray as unknown as { query: string }).query = "a";
    (picker as unknown as { search: string }).search = "b";
    await settle(tray);
    await settle(picker);
    const before = r.lists();
    await settle(tray);
    await settle(picker);
    expect(r.lists()).toBe(before);
  });
});
