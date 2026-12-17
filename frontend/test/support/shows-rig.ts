import { ContextProvider } from "@lit/context";
import { expect, vi } from "vitest";
import type { Rotation } from "../../src/api/contract";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import type { Transport } from "../../src/data/transport";
import type { AfFrameShows } from "../../src/views/frames/frame-shows";
import type { AfShowsEditor } from "../../src/views/frames/shows-editor";
import "../../src/views/frames/frame-shows";
import "../../src/views/frames/shows-editor";

export const SOFA = "AA0000000003";
export const BUERO = "AA0000000001";

export interface Rig {
  store: Store;
  host: HTMLElement;
  calls: { type: string; payload: Record<string, unknown> }[];
}

/** A store on the mock backend (one of the frame-shows fixtures) that records every call. */
export async function rig(fixture: string): Promise<Rig> {
  const mock = createMockTransport({ delayScale: 0, fixture });
  const calls: Rig["calls"] = [];
  const transport: Transport = {
    call: (async (type: string, payload: Record<string, unknown>) => {
      calls.push({ type, payload });
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: (h) => mock.subscribe(h),
    upload: (f, o) => mock.upload(f, o),
    uploadBackground: (f, n, o) => mock.uploadBackground(f, n, o),
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  return { store, host, calls };
}

/** Replaces one stored rotation, as an event from the backend would. */
export function patchRotation(r: Rig, id: string, change: Partial<Rotation>): void {
  r.store.state = { ...r.store.state, rotations: r.store.state.rotations.map((x) => (x.id === id ? { ...x, ...change } : x)) };
}

export async function section(r: Rig, deviceId = SOFA): Promise<{ el: AfFrameShows; root: ShadowRoot }> {
  const el = document.createElement("af-frame-shows") as AfFrameShows;
  el.deviceId = deviceId;
  el.basePath = "/artframe";
  r.host.append(el);
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector(".sentence")).toBeTruthy());
  return { el, root: el.shadowRoot! };
}

export async function editor(r: Rig, deviceId = SOFA): Promise<{ el: AfShowsEditor; root: ShadowRoot }> {
  const el = document.createElement("af-shows-editor") as AfShowsEditor;
  el.deviceId = deviceId;
  el.basePath = "/artframe";
  r.host.append(el);
  el.open = true;
  await el.updateComplete;
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector(".live")).toBeTruthy());
  return { el, root: el.shadowRoot! };
}

export const text = (e: Node | null | undefined): string => (e?.textContent ?? "").replace(/\s+/g, " ").trim();
export const save = (root: ShadowRoot): HTMLElement => root.querySelector<HTMLElement>("af-button[variant=primary]")!;
export const upserts = (r: Rig): Record<string, unknown>[] => r.calls.filter((c) => c.type === "artframe_studio/rotation/upsert").map((c) => c.payload.rotation as Record<string, unknown>);
export const mode = (root: ShadowRoot, id: string): void => {
  root.querySelector("af-segmented.mode")!.dispatchEvent(new CustomEvent("af-change", { detail: id, bubbles: true, composed: true }));
};
