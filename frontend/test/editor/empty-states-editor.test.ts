// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { ApiError } from "../../src/data/transport";
import { setLanguage } from "../../src/i18n";
import { mountStudio, studioMarkup, type StudioApi, type StudioHost } from "../../src/editor/engine";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";
import { defaultRecipe } from "../../src/editor/recipe";
import { studioTargets } from "../../src/editor/targets";
import type { AfStudio } from "../../src/editor/af-studio";
import "../../src/editor/af-studio";
import { readFlatCss } from "../support/css-text";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

const tick = async (n = 4): Promise<void> => {
  for (let i = 0; i < n; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};

/** af-studio under a store, without or with an image. */
async function studioRig(withImage: boolean): Promise<{ el: AfStudio; store: Store; closes: string[] }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const el = document.createElement("af-studio") as AfStudio;
  const closes: string[] = [];
  el.addEventListener("studio-close", (e) => closes.push((e as CustomEvent<string>).detail));
  if (withImage) {
    await store.loadLibrary({ view: "all" });
    el.image = store.image(Object.values(store.state.libraries)[0]?.images[0]?.id ?? "") ?? ({ id: "x", width: 400, height: 300 } as ImageEntry);
  }
  host.append(el);
  await tick();
  return { el, store, closes };
}

const emptyOf = (el: AfStudio): HTMLElement => el.shadowRoot!.querySelector("af-empty") as HTMLElement;
const headlineOf = (e: HTMLElement): string => e.shadowRoot!.querySelector("[data-headline]")!.textContent!.trim();
const buttonOf = (e: HTMLElement): HTMLElement => e.querySelector("af-button")!;

/** The engine in happy-dom; the picture loads or fails as the test says. */
let imageMode: "load" | "error" = "load";
let hostCalls: string[] = [];
let sendImpl: () => Promise<void> = async () => undefined;
function mount(): { root: ShadowRoot; api: StudioApi; $: (q: string) => HTMLElement } {
  const holder = document.createElement("div");
  document.body.append(holder);
  const root = holder.attachShadow({ mode: "open" });
  const tpl = document.createElement("template");
  tpl.innerHTML = studioMarkup();
  root.append(tpl.content);
  const { targets, active } = studioTargets([{ info: { device_id: "AA1", name: "Büro links", mounting: 0, mat_percent: 0 } } as never], ["AA1"]);
  const h: StudioHost = {
    root,
    id: "i",
    title: "Titel",
    src: "x.jpg",
    origW: 400,
    origH: 300,
    targets,
    target: active,
    recipe: defaultRecipe(),
    draft: null,
    rev: 0,
    save: async () => 1,
    latest: async () => ({ recipe: defaultRecipe(), rev: 1, by: null }),
    send: () => sendImpl(),
    close: () => hostCalls.push("close"),
    discarded() {},
    openFrame() {},
    chooseImage: () => hostCalls.push("choose"),
  };
  const api = mountStudio(h);
  return { root, api, $: (q) => root.querySelector<HTMLElement>(q)! };
}

beforeEach(() => {
  setLanguage("de");
  imageMode = "load";
  hostCalls = [];
  sendImpl = async () => undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal(
    "Image",
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 400;
      naturalHeight = 300;
      decoding = "";
      crossOrigin = "";
      set src(_v: string) {
        queueMicrotask(() => (imageMode === "error" ? this.onerror?.() : this.onload?.()));
      }
    },
  );
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("I1 to I3: no picture to judge", () => {
  it("I1: opened without an image", async () => {
    const { el, closes } = await studioRig(false);
    const e = emptyOf(el);
    expect(headlineOf(e)).toBe("Kein Bild geöffnet");
    const b = buttonOf(e);
    expect(b.textContent!.trim()).toBe("Bild wählen");
    expect(b.getAttribute("variant")).toBe("primary");
    expect(b.getAttribute("icon")).toBe("library");
    expect(el.shadowRoot!.querySelector("#app, af-frame")).toBeNull();
    b.click();
    expect(closes).toEqual(["library"]);
    setLanguage("en");
    el.requestUpdate();
    await tick();
    expect(headlineOf(emptyOf(el))).toBe("No image open");
  });

  it("I2: the original is gone", async () => {
    const { el, store } = await studioRig(true);
    // the image stood in the library when the studio opened, then it left
    (el as unknown as { seen: boolean }).seen = true;
    for (const cache of Object.values(store.state.libraries)) cache.images = [];
    el.requestUpdate();
    await tick();
    const e = emptyOf(el);
    expect(headlineOf(e)).toBe("Das Original fehlt");
    expect(buttonOf(e).textContent!.trim()).toBe("Anderes Bild wählen");
    expect(buttonOf(e).getAttribute("variant")).toBe("primary");
    expect(buttonOf(e).getAttribute("icon")).toBe("library");
    setLanguage("en");
    el.requestUpdate();
    await tick();
    expect(headlineOf(emptyOf(el))).toBe("The original is gone");
  });

  it("I3: the file cannot be opened", async () => {
    imageMode = "error";
    const { root, $ } = mount();
    await tick();
    const err = $("#stageErr");
    expect(err.hidden).toBe(false);
    expect(headlineOf(err)).toBe("Das Bild ließ sich nicht öffnen");
    const b = err.querySelector("af-button")!;
    expect(b.textContent!.trim()).toBe("Anderes Bild wählen");
    expect(b.getAttribute("variant")).toBe("primary");
    expect(root.querySelector("#btnRetry")).toBeNull();
    b.click();
    expect(hostCalls).toEqual(["choose"]);
    // no filled overlay and no grey stage behind the statement
    const css = readFlatCss(join(__dirname, "../../src/editor"), "studio.css");
    expect(css).not.toMatch(/\.stage-err[^{]*\{[^}]*background/);
    expect(css).toMatch(/#app\.no-img \.console, #app\.no-img \.ground, [^{]*\.frame-box[^{]*\{ display: none; \}/);
    // the header keeps no format, size, undo, redo or orphan divider for a picture that never opened
    expect(css).toMatch(/#app\.no-img \.c-title :is\(\.fmt, \.src-size\), #app\.no-img \.undo-group, #app\.no-img \.tb-sep \{ display: none; \}/);
  });
});

describe("I4 to I9: notices, toasts and buttons", () => {
  it("I4: zoom at the limit leaves a lasting notice without an action", async () => {
    vi.useFakeTimers();
    const { api, root } = mount();
    await vi.advanceTimersByTimeAsync(10);
    const dbg = api.debug as { zoomAt: (f: number, x: number, y: number, o?: object) => void; solve: () => { sMax: number; sFill0: number } };
    dbg.zoomAt(1e6, 0, 0, { snap: false });
    const n = root.querySelector('#cNotices [data-key="zoom"]') as HTMLElement & { text: string };
    expect(n.text).toBe("Weiter vergrößern geht nicht. Das Original hat dafür zu wenige Pixel.");
    expect((n as unknown as { tone: string }).tone).toBe("neutral");
    expect(n.querySelector("af-button, af-icon-button")).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(root.querySelector('#cNotices [data-key="zoom"]')).not.toBeNull();
  });

  it("I5: a failed send names the cause and the toast sends again", async () => {
    const { $ } = mount();
    await tick();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let calls = 0;
    sendImpl = async () => {
      calls += 1;
      if (calls === 1) throw new ApiError("socket closed: 502 upstream", "timeout");
    };
    const send = $("#btnSend");
    const bareSend = async (): Promise<void> => {
      send.dispatchEvent(new CustomEvent("af-send"));
      await tick();
    };
    await bareSend(); // the first press shows the proof tip
    await bareSend();
    const toast = $("#toasts .toast");
    expect(toast.textContent).toContain("Nicht gesendet: Die SwitchBot-Cloud hat nicht geantwortet.");
    expect(toast.textContent).not.toContain("502");
    expect(warn).toHaveBeenCalled();
    const act = toast.querySelector("af-button")!;
    expect(act.getAttribute("variant")).toBe("quiet");
    expect(act.textContent).toBe("Erneut senden");
    act.click();
    await tick();
    expect(calls).toBe(2);
    expect($("#toasts .toast").textContent).toContain("gesendet");
    warn.mockRestore();
  });

  it("I5: an unknown failure names no cause and offers the resend; a used up budget offers none", async () => {
    const { $ } = mount();
    await tick();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let code = "unknown";
    sendImpl = async () => {
      throw new ApiError("boom", code);
    };
    const send = $("#btnSend");
    const press = async (): Promise<void> => {
      send.dispatchEvent(new CustomEvent("af-send"));
      await tick();
    };
    await press(); // proof tip
    await press();
    let toast = $("#toasts .toast");
    expect(toast.textContent).toContain("Nicht gesendet: Das Bild ist nicht beim Rahmen angekommen.");
    expect(toast.textContent).not.toContain("SwitchBot");
    expect(toast.querySelector("af-button")).not.toBeNull();
    $("#toasts .toast").remove();
    code = "budget_exhausted";
    await press();
    toast = $("#toasts .toast");
    expect(toast.textContent).toContain("nimmt heute keine Anfragen mehr an");
    expect(toast.querySelector("af-button")).toBeNull();
    warn.mockRestore();
  });

  it("I6: the amount without a helper offers a secondary action", async () => {
    const { api, $ } = mount();
    await tick();
    const dbg = api.debug as { setTool: (t: string) => void; setItem: (id: string) => void };
    dbg.setTool("light");
    dbg.setItem("amount");
    const way = $("#pickHelper");
    expect(way.getAttribute("variant")).toBe("secondary");
    expect(way.textContent!.trim()).toBe("Hilfe wählen");
  });

  it("I7: no WebGL 2 leaves a notice that stays until it is dismissed", async () => {
    vi.useFakeTimers();
    const { root } = mount();
    await vi.advanceTimersByTimeAsync(10);
    const n = root.querySelector('#cNotices [data-key="webgl"]') as HTMLElement & { text: string };
    expect(n.text).toBe("Einfache Vorschau: Dieser Browser bietet kein WebGL 2. Das gesendete Bild ist davon nicht betroffen.");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(root.querySelector('#cNotices [data-key="webgl"]')).not.toBeNull();
    n.querySelector<HTMLElement>("af-icon-button")!.click();
    expect(root.querySelector('#cNotices [data-key="webgl"]')).toBeNull();
  });

  it("I8: no tilt is a visible toast", async () => {
    const { api, root } = mount();
    await tick();
    (api.debug as { autoStraighten: () => void }).autoStraighten();
    const toast = root.querySelector("#toasts .toast");
    expect(toast?.textContent).toContain("Keine Schräglage gefunden. Das Bild bleibt, wie es ist.");
  });

  it("I9: undo and redo stay focusable while empty and do nothing", async () => {
    const { $ } = mount();
    await tick();
    for (const [id, tip] of [
      ["#btnUndo", "Nichts rückgängig zu machen"],
      ["#btnRedo", "Nichts zu wiederholen"],
    ] as const) {
      const b = $(id);
      await (b as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      const inner = b.shadowRoot!.querySelector("button")!;
      expect(inner.hasAttribute("disabled")).toBe(false);
      expect(inner.getAttribute("aria-disabled")).toBe("true");
      expect(inner.getAttribute("aria-label")).toBe(tip);
      expect(inner.tabIndex).not.toBe(-1);
      const before = $("#app").innerHTML;
      b.click();
      expect($("#app").innerHTML).toBe(before);
    }
  });
});

describe("I3 through the library: Anderes Bild wählen leaves for the library grid", () => {
  it("I3: the open studio's failed image does not lead back to itself", async () => {
    imageMode = "error";
    await import("../../src/views/library/library-view");
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    const routes: string[] = [];
    host.addEventListener("af-navigate", (e) => routes.push((e as CustomEvent<string>).detail));
    const view = document.createElement("af-view-library") as HTMLElement & { route: unknown; updateComplete: Promise<boolean> };
    view.route = parseRoute("/library/image/img-0001/studio");
    host.append(view);
    document.body.append(host);
    for (let i = 0; i < 20; i += 1) {
      await new Promise((r) => setTimeout(r, 10));
      await view.updateComplete;
    }
    const studio = view.shadowRoot!.querySelector("af-studio")!;
    const err = studio.shadowRoot!.querySelector<HTMLElement>("#stageErr")!;
    expect(err.hidden).toBe(false);
    err.querySelector<HTMLElement>("af-button")!.click();
    expect(routes.at(-1)).toBe("/library");
  });
});
