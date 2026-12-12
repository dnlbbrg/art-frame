import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import type { Rotation } from "../../src/api/contract";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { ApiError, type Transport } from "../../src/data/transport";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/schedules/schedules-view";

/** The fields of a sent command this file reads. */
export type SentPayload = { rotation: Rotation };

export const NOW = Date.UTC(2026, 11, 10, 12);

export const settle = async (el: { updateComplete: Promise<unknown> }, rounds = 10): Promise<void> => {
  for (let i = 0; i < rounds; i += 1) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};
export const q = <T extends Element = HTMLElement>(el: Element, sel: string): T | null => el.shadowRoot?.querySelector<T>(sel) ?? null;
export const qa = <T extends Element = HTMLElement>(el: Element, sel: string): T[] => [...(el.shadowRoot?.querySelectorAll<T>(sel) ?? [])];
export async function mount(fixture: string, opts: { path?: string; size?: PanelSize; lang?: "de" | "en"; fail?: string[]; failWhen?: (type: string, payload: SentPayload) => boolean } = {}) {
  setLanguage(opts.lang ?? "de", "24");
  const sent: { type: string; payload: SentPayload }[] = [];
  const mock = createMockTransport({ delayScale: 0, fixture, now: () => NOW });
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      sent.push({ type, payload: payload as SentPayload });
      if (opts.fail?.includes(type) || opts.failWhen?.(type, payload as SentPayload)) throw new ApiError("refused", "timeout");
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: mock.subscribe,
  };
  const store = new Store({ now: () => NOW });
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: opts.size ?? "wide" });
  const view = document.createElement("af-view-schedules") as LitElement & { route?: unknown };
  view.route = parseRoute(opts.path ?? "/schedules");
  host.append(view);
  document.body.append(host);
  await settle(view);
  const navigated: string[] = [];
  view.addEventListener("af-navigate", (e) => navigated.push((e as CustomEvent<string>).detail));
  return { view, store, sent, navigated };
}

export const editorOf = (view: Element): LitElement => q<LitElement>(view, "af-schedule-editor")!;
export const toastTexts = (store: Store): string[] => store.state.toasts.map((t) => t.text);
