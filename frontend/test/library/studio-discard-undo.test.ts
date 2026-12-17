// @vitest-environment happy-dom
// "Rückgängig" after a discarded edit brings the discarded recipe back into the editor, and a draft nobody asked for
// never lingers: it is held only from the click until the editor is left again.
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { defaultRecipe, type Recipe } from "../../src/editor/recipe";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
type Studio = HTMLElement & { draft: Recipe | null };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 200 && (i < 20 || !customElements.get("af-studio")); i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

const STUDIO = "/library/image/img-0001/studio";
const draft: Recipe = { ...defaultRecipe(), fh: true };

async function mount() {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const routes: string[] = [];
  host.addEventListener("af-navigate", (e) => routes.push((e as CustomEvent<string>).detail));
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(STUDIO);
  host.append(view);
  document.body.append(host);
  await settle(view);
  const studio = (): Studio | null => view.shadowRoot!.querySelector<Studio>("af-studio");
  /** The shell follows what the view asked for. */
  const go = async (path: string): Promise<void> => {
    view.route = parseRoute(path);
    await settle(view);
  };
  /** Discard the edit the way the editor does: it reports the draft, then closes. */
  const discard = (): void => {
    studio()!.dispatchEvent(new CustomEvent("studio-discarded", { detail: { id: "img-0001", draft }, bubbles: true, composed: true }));
    studio()!.dispatchEvent(new CustomEvent("studio-close", { detail: "done", bubbles: true, composed: true }));
  };
  return { store, view, routes, studio, go, discard };
}

describe("undoing a discarded edit", () => {
  it("hands the discarded recipe to the editor that the toast reopens", async () => {
    const { store, routes, studio, go, discard } = await mount();
    discard();
    await go("/library/image/img-0001");
    const toast = store.state.toasts.at(-1)!;
    expect(toast.text).toBe("Änderungen verworfen.");
    toast.action!.run();
    expect(routes.at(-1)).toBe(STUDIO);
    await go(STUDIO);
    expect(studio()!.draft).toEqual(draft);
  });

  it("forgets the draft when the editor is left, so a later editor starts from the stored edit", async () => {
    const { store, studio, go, discard } = await mount();
    discard();
    await go("/library/image/img-0001");
    store.state.toasts.at(-1)!.action!.run();
    await go(STUDIO);
    expect(studio()!.draft).toEqual(draft);
    await go("/library");
    await go(STUDIO);
    expect(studio()!.draft).toBeNull();
  });

  it("starts the next editor from the stored edit when the discard left by navigation and nobody undid it", async () => {
    const { studio, go } = await mount();
    studio()!.dispatchEvent(new CustomEvent("studio-discarded", { detail: { id: "img-0001", draft }, bubbles: true, composed: true }));
    await go("/library");
    await go(STUDIO);
    expect(studio()!.draft).toBeNull();
  });
});
