// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { createMockTransport } from "../src/data/mock";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-unit";

// Rahmen page: an untitled frame picture links to its protected copy in the library.

interface Rig {
  store: Store;
  host: HTMLElement;
}

async function rig(size: PanelSize = "wide"): Promise<Rig> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  document.body.append(host);
  return { store, host };
}

function patchFirst(r: Rig, change: Partial<FrameEntry>): string {
  const id = r.store.state.frames[0]!.info.device_id;
  r.store.state = { ...r.store.state, frames: r.store.state.frames.map((f) => (f.info.device_id === id ? { ...f, ...change } : f)) };
  return id;
}

async function mount(r: Rig, tag: string, props: Record<string, unknown>): Promise<HTMLElement & { updateComplete: Promise<unknown> }> {
  const el = document.createElement(tag) as HTMLElement & { updateComplete: Promise<unknown> };
  Object.assign(el, props);
  r.host.append(el);
  await el.updateComplete;
  return el;
}

const LABEL = "Bild aus der SwitchBot-App";
/** The card keeps compounds whole with a non-breaking hyphen; compare the plain words. */
const words = (el: Element | null | undefined): string => el?.textContent?.replace(/\u2011/g, "-").trim() ?? "";
const COPY = "img-frame-1";

/** The element that carries the app picture label in each view. */
const labelOf = (el: HTMLElement, tag: string): Element | null | undefined => el.shadowRoot?.querySelector(".caption .source");

afterEach(() => {
  document.body.innerHTML = "";
  setLanguage("de");
});

describe("Rahmen page links an untitled picture to its library copy", () => {
  const tag = "af-frame-detail";
  for (const size of ["wide", "narrow"] as const) {
    it(`${tag} ${size}: untitled frame picture links to its library copy`, async () => {
      setLanguage("de");
      const r = await rig(size);
      const id = patchFirst(r, { current_title: null, current_image_id: COPY });
      const el = await mount(r, tag, { deviceId: id, basePath: "/af" });
      const label = labelOf(el, tag);
      expect(words(label)).toBe(LABEL);
      const link = label?.querySelector("a");
      expect(link?.getAttribute("href")).toBe(`/af/library/image/${COPY}?from=${encodeURIComponent(`/frames/${id}`)}`);
      expect(words(link)).toBe(LABEL);
    });

    it(`${tag} ${size}: label stays plain without a library copy`, async () => {
      setLanguage("de");
      const r = await rig(size);
      const id = patchFirst(r, { current_title: null, current_image_id: null });
      const el = await mount(r, tag, { deviceId: id, basePath: "/af" });
      const label = labelOf(el, tag);
      expect(words(label)).toBe(LABEL);
      expect(label?.querySelector("a")).toBeNull();
    });
  }
});

// The card heads its label with the frame's name and says nowhere which app a picture came from, so an
// untitled picture has no library link on the card. The link lives on the wide and the narrow detail only.
describe("Frames card keeps no app picture line", () => {
  it("af-frame-unit: untitled picture with a library copy shows no label and no link", async () => {
    setLanguage("de");
    const r = await rig();
    const id = patchFirst(r, { current_title: null, current_image_id: COPY });
    const el = await mount(r, "af-frame-unit", { deviceId: id, basePath: "/af" });
    expect(el.shadowRoot?.querySelector("a.copy")).toBeNull();
    expect(el.shadowRoot?.querySelector(".label a")).toBeNull();
    expect(words(el.shadowRoot?.querySelector(".label"))).not.toContain(LABEL);
  });
});
