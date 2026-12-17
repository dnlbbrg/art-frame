import { ContextProvider } from "@lit/context";
import type { ImageEntry } from "../../src/api/contract";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { parseRoute } from "../../src/nav";
import type { JobContext, UploadJob } from "../../src/views/library/uploads";
import type { ToolbarSpec } from "../../src/views/mobile/chrome";

/** The library view as the tests reach it: its private queue, drag and helpers. */
export type LibraryView = HTMLElement & {
  route: unknown;
  updateComplete: Promise<boolean>;
  queue: { options: { upload: (file: File, ctx: JobContext) => Promise<ImageEntry> } };
  addFiles: (files: File[], album?: string | null) => void;
  toolbarSpec: () => ToolbarSpec | null;
  drag: { over: boolean; album: string | null };
  jobs: UploadJob[];
  selected: ReadonlySet<string>;
  q: string;
  format: string;
};

export interface Rig {
  store: Store;
  view: LibraryView;
  routes: string[];
}

export async function settle(view: LibraryView, rounds = 12): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

/** The library view on the mock backend, as an admin or as a member, at one panel size. */
export async function mountLibrary(
  path: string,
  options: { admin?: boolean; size?: PanelSize; fixture?: string; call?: (type: string, payload: unknown, next: () => Promise<unknown>) => Promise<unknown> } = {},
): Promise<Rig> {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  const store = new Store();
  const mock = createMockTransport({ delayScale: 0, fixture: options.fixture ?? "default" });
  // a test can hold or fail one call (the library list, say) and let every other through
  const call = options.call;
  await store.start(call ? { ...mock, call: ((type: string, payload: unknown) => call(type, payload, () => mock.call(type as never, payload as never))) as typeof mock.call } : mock);
  (store as unknown as { set(p: object): void }).set({ isAdmin: options.admin ?? true });
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: options.size ?? "wide" });
  const routes: string[] = [];
  host.addEventListener("af-navigate", (e) => routes.push((e as CustomEvent<string>).detail));
  const view = document.createElement("af-view-library") as unknown as LibraryView;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view, routes };
}

/** A file the mock backend takes for a picture: the same name and size are the same bytes. */
export const picture = (name: string, bytes = 1): File => new File([new Uint8Array(bytes)], name, { type: "image/png" });

/** A file drag event with files, as the browser fires it on `target` (it bubbles out of shadow trees). */
export function fileEvent(type: "dragenter" | "dragover" | "dragleave" | "drop", target: EventTarget, files: File[] = [], itemTypes = ["image/png"]): DragEvent {
  const e = new Event(type, { bubbles: true, composed: true, cancelable: true }) as DragEvent;
  Object.defineProperty(e, "dataTransfer", { value: { types: ["Files"], files, items: itemTypes.map((type) => ({ kind: "file", type })) } });
  target.dispatchEvent(e);
  return e;
}

/** The text of the toasts the store holds. */
export const toasts = (store: Store): string[] => store.state.toasts.map((t) => t.text);
