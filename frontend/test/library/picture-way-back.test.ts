// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { layerPhaseContext, type LayerPhase } from "../../src/data/activity";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import type { NavigateEvent } from "../../src/events";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { withFrom } from "../../src/return-path";
import type { LibViewer } from "../../src/views/library/lib-viewer";
import "../../src/views/library/strings";

const FRAME = "AA0000000003";
const FRAME_NAME = "Sofa";
/** A frame page that was itself opened from a wall: the whole way has to survive. */
const FROM = withFrom(`/frames/${FRAME}`, "/wall/place-living");
const IMAGE = "img-0001";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
}, 30_000);
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
type Going = [string, string];

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount(path: string, before: (store: Store) => Promise<unknown> = async () => undefined) {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  await before(store);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
  const phase = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  const went: Going[] = [];
  host.addEventListener("af-navigate", (e) => went.push([(e as NavigateEvent).detail, (e as NavigateEvent).mode]));
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view, went, phase };
}

const viewerOf = (view: View): LibViewer => view.shadowRoot!.querySelector("lib-viewer")!;
const inViewer = <T extends HTMLElement>(view: View, selector: string): T => viewerOf(view).shadowRoot!.querySelector<T>(selector)!;
const swipeDown = (view: View): void => {
  const stage = inViewer(view, ".stage");
  stage.setPointerCapture = () => undefined;
  const at = (type: string, clientY: number) => stage.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "touch", clientX: 100, clientY, bubbles: true }));
  at("pointerdown", 100);
  at("pointermove", 500);
  at("pointerup", 500);
};
const inTrash = (store: Store) => store.actions.trashImages([IMAGE]);

interface Exit {
  name: string;
  image?: string;
  before?: (store: Store) => Promise<unknown>;
  act: (view: View) => unknown;
  /** Where it leads without an origin. */
  usual: string;
  mode: string;
}

const EXITS: Exit[] = [
  { name: "the close button", act: (v) => inViewer(v, ".close").click(), usual: "/library", mode: "back" },
  { name: "Escape", act: () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })), usual: "/library", mode: "back" },
  { name: "swiping down", act: swipeDown, usual: "/library", mode: "back" },
  {
    name: "moving the picture to the trash",
    act: (v) => inViewer(v, ".bar af-menu").dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } })),
    usual: "/library",
    mode: "leave",
  },
  { name: "the text button of a trashed picture", before: inTrash, act: (v) => inViewer(v, "af-empty.trashed af-button").click(), usual: "/library", mode: "back" },
  { name: "restoring from the trash", before: inTrash, act: (v) => inViewer(v, 'af-button[icon="restore"]').click(), usual: "/library/trash", mode: "back" },
  {
    name: "deleting for good",
    before: inTrash,
    act: (v) => {
      Object.assign(v, { confirm: { kind: "purge", ids: [IMAGE] } });
      return (v as unknown as { runConfirm(): Promise<void> }).runConfirm();
    },
    usual: "/library",
    mode: "leave",
  },
  { name: "the button of a missing picture", image: "img-nowhere", act: (v) => v.shadowRoot!.querySelector<HTMLElement>("af-empty.state af-button")!.click(), usual: "/library", mode: "leave" },
];

describe("leaving a picture", () => {
  describe.each(EXITS)("$name", ({ image = IMAGE, before, act, usual, mode }) => {
    it("goes back to the frame it was opened from, with that frame's own way back", async () => {
      const { view, went } = await mount(withFrom(`/library/image/${image}`, FROM), before);
      await act(view);
      await settle(view);
      expect(went).toEqual([[FROM, mode]]);
    });

    it("goes to the library without an origin", async () => {
      const { view, went } = await mount(`/library/image/${image}`, before);
      await act(view);
      await settle(view);
      expect(went).toEqual([[usual, mode]]);
    });
  });

  it("an address that leads out of the panel counts as none", async () => {
    const { view, went } = await mount(`/library/image/${IMAGE}?from=${encodeURIComponent("//evil.example")}`);
    inViewer(view, ".close").click();
    expect(went).toEqual([["/library", "back"]]);
  });

  it("the next picture keeps the way back and takes the entry over", async () => {
    const { view, went } = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    const { next, prev } = viewerOf(view).neighbours;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: next ? "ArrowRight" : "ArrowLeft" }));
    expect(went).toEqual([[withFrom(`/library/image/${(next ?? prev)!.id}`, FROM), "replace"]]);
  });

  it("opening an album from the viewer stays a way forward", async () => {
    const { view, went } = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    viewerOf(view).dispatchEvent(new CustomEvent("lib-open-album", { detail: "album-natur" }));
    expect(went).toEqual([["/library/album/album-natur", "push"]]);
  });

  it("hidden behind the frame page it leaves Escape and the arrows alone", async () => {
    const { view, went, phase } = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    phase.setValue("hidden");
    for (const key of ["Escape", "ArrowRight", "ArrowLeft"]) window.dispatchEvent(new KeyboardEvent("keydown", { key }));
    expect(went).toEqual([]);
    phase.setValue("active");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(went).toEqual([[FROM, "back"]]);
    expect(view.isConnected).toBe(true);
  });
});

describe("the words say where it goes", () => {
  it("names the frame on the close button and on the button of a trashed and a missing picture", async () => {
    const open = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    expect(inViewer(open.view, ".close").getAttribute("label")).toBe(`Zurück zu ${FRAME_NAME}`);
    const trashed = await mount(withFrom(`/library/image/${IMAGE}`, FROM), inTrash);
    expect(inViewer(trashed.view, "af-empty.trashed af-button").textContent).toBe(`Zurück zu ${FRAME_NAME}`);
    const gone = await mount(withFrom("/library/image/img-nowhere", FROM));
    expect(gone.view.shadowRoot!.querySelector("af-empty.state af-button")!.textContent).toBe(`Zurück zu ${FRAME_NAME}`);
  });

  it("keeps the library's words when it leads to the library", async () => {
    const open = await mount(`/library/image/${IMAGE}`);
    expect(inViewer(open.view, ".close").getAttribute("label")).toBe("Schließen");
    const trashed = await mount(`/library/image/${IMAGE}`, inTrash);
    expect(inViewer(trashed.view, "af-empty.trashed af-button").textContent).toBe("Zur Bibliothek");
  });
});

describe("undo after moving a picture to the trash", () => {
  it("brings the picture back and moves nobody, also when the library is off screen or gone", async () => {
    const { store, view, went, phase } = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    inViewer(view, ".bar af-menu").dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
    await settle(view);
    expect(store.state.fates[IMAGE]).toBe("trashed");
    went.length = 0;
    phase.setValue("hidden");
    view.remove();
    store.state.toasts.at(-1)!.action!.run();
    await settle(view);
    expect(store.state.fates[IMAGE]).toBe("restored");
    await store.loadLibrary({ view: "all" });
    expect(store.image(IMAGE)?.trashed_at ?? null).toBeNull();
    expect(went).toEqual([]);
  });

  it("leaves the user on the picture opened meanwhile and says nothing more", async () => {
    const { store, view, went } = await mount(`/library/image/${IMAGE}`);
    inViewer(view, ".bar af-menu").dispatchEvent(new CustomEvent("af-select", { detail: { id: "trash" } }));
    await settle(view);
    view.route = parseRoute("/library/image/img-0004");
    await settle(view);
    went.length = 0;
    const toasts = store.state.toasts.length;
    store.state.toasts.at(-1)!.action!.run();
    await settle(view);
    expect(store.state.fates[IMAGE]).toBe("restored");
    expect(went).toEqual([]);
    expect(store.state.toasts.length).toBeLessThanOrEqual(toasts);
  });
});

describe("the editor keeps the way back", () => {
  const STUDIO = `/library/image/${IMAGE}/studio`;
  const close = (view: View, reason: string): void => (view as unknown as { closeStudio(id: string, reason: string): void }).closeStudio(IMAGE, reason);

  it("opens from the viewer with the viewer's origin", async () => {
    const { view, went } = await mount(withFrom(`/library/image/${IMAGE}`, FROM));
    viewerOf(view).dispatchEvent(new CustomEvent("lib-edit", { detail: IMAGE }));
    view.dispatchEvent(new CustomEvent("af-shortcut", { detail: "e" }));
    expect(went).toEqual([
      [withFrom(STUDIO, FROM), "push"],
      [withFrom(STUDIO, FROM), "push"],
    ]);
  });

  it.each(["done", "discarded"])("%s: closes to the viewer, which still knows the frame", async (reason) => {
    const { view, went } = await mount(withFrom(STUDIO, FROM));
    close(view, reason);
    expect(went).toEqual([[withFrom(`/library/image/${IMAGE}`, FROM), "leave"]]);
  });

  it.each(["done", "sent"])("%s: opened from the frame it closes to the frame with the frame's own way back", async (reason) => {
    const { view, went } = await mount(withFrom(`${STUDIO}?for=${FRAME}&return=frame`, FROM));
    close(view, reason);
    expect(went).toEqual([[FROM, "leave"]]);
  });

  it("a link without an origin still closes to the frame it edits for", async () => {
    const { view, went } = await mount(`${STUDIO}?for=${FRAME}&return=frame`);
    close(view, "done");
    expect(went).toEqual([[`/frames/${FRAME}`, "leave"]]);
  });

  it("choosing another picture stays a way forward into the library", async () => {
    const { view, went } = await mount(withFrom(STUDIO, FROM));
    close(view, "library");
    expect(went).toEqual([["/library", "push"]]);
  });

  it("a part that failed to load closes to the viewer with the origin", async () => {
    const { view, went } = await mount(withFrom(STUDIO, FROM));
    (view as unknown as { partFailed(id: string): void }).partFailed("studio");
    expect(went).toEqual([[withFrom(`/library/image/${IMAGE}`, FROM), "leave"]]);
  });

  it("restoring a discarded edit opens the editor with the origin again", async () => {
    const { store, view, went } = await mount(withFrom(STUDIO, FROM));
    (view as unknown as { studioDiscarded(id: string, draft: unknown): void }).studioDiscarded(IMAGE, {});
    store.state.toasts.at(-1)!.action!.run();
    expect(went).toHaveLength(1);
    expect(parseRoute(went[0]![0])).toEqual(parseRoute(withFrom(STUDIO, FROM)));
  });

  describe("when the picture is gone from under the editor", () => {
    const GONE = `/library/image/img-nowhere/studio`;
    const chooseAnother = async (path: string) => {
      const mounted = await mount(path);
      mounted.view.shadowRoot!.querySelector("af-studio")!.dispatchEvent(new CustomEvent("studio-close", { detail: "library" }));
      return mounted.went;
    };

    it("leads back to the page it was opened from", async () => {
      expect(await chooseAnother(withFrom(GONE, FROM))).toEqual([[FROM, "leave"]]);
    });

    it("leads back to the frame it edits for when no address came along", async () => {
      expect(await chooseAnother(`${GONE}?for=${FRAME}&return=frame`)).toEqual([[`/frames/${FRAME}`, "leave"]]);
    });

    it("goes to the library as before when it was opened from there", async () => {
      expect(await chooseAnother(GONE)).toEqual([["/library", "push"]]);
    });
  });
});
