// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { ApiError, type Transport } from "../../src/data/transport";
import { setLanguage } from "../../src/i18n";
import type { AfStudio } from "../../src/editor/af-studio";
import "../../src/editor/af-studio";
import "../../src/views/library/strings";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

const tick = async (n = 6): Promise<void> => {
  for (let i = 0; i < n; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};

/** af-studio over a mock transport whose get_edit fails while `failing.on` is set. */
async function rig(): Promise<{ el: AfStudio; failing: { on: boolean }; calls: string[]; closes: string[] }> {
  const mock = createMockTransport({ delayScale: 0 });
  const failing = { on: true };
  const calls: string[] = [];
  const transport: Transport = {
    ...mock,
    call: (type, payload) => {
      calls.push(type);
      if (type === "artframe_studio/library/get_edit" && failing.on) return Promise.reject(new ApiError("socket closed", "timeout"));
      return mock.call(type, payload);
    },
  };
  const store = new Store();
  await store.start(transport);
  await store.loadLibrary({ view: "all" });
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const el = document.createElement("af-studio") as AfStudio;
  el.image = Object.values(store.state.libraries)[0]!.images[0]!;
  const closes: string[] = [];
  el.addEventListener("studio-close", (e) => closes.push((e as CustomEvent<string>).detail));
  host.append(el);
  await tick();
  return { el, failing, calls, closes };
}

beforeEach(() => {
  setLanguage("de");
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
        queueMicrotask(() => this.onload?.());
      }
    },
  );
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The load error is the host's own af-empty; the engine's hidden picture error sits inside #app. */
const emptyOf = (el: AfStudio): HTMLElement | null => (Array.from(el.shadowRoot!.children).find((c) => c.localName === "af-empty") as HTMLElement | undefined) ?? null;

describe("a stored edit that cannot be loaded", () => {
  it("keeps the engine closed and says why, so a save cannot replace the crop unseen", async () => {
    const { el, closes } = await rig();
    expect(el.shadowRoot!.querySelector("#app")).toBeNull();
    expect(el.debug).toBeUndefined();
    const e = emptyOf(el)!;
    expect(e.shadowRoot!.querySelector("[data-headline]")!.textContent!.trim()).toBe("Die gespeicherte Bearbeitung ließ sich nicht laden");
    const [retry, other] = Array.from(e.querySelectorAll("af-button"));
    expect(other!.textContent!.trim()).toBe("Anderes Bild wählen");
    expect(other!.getAttribute("variant")).toBe("secondary");
    other!.click();
    expect(closes).toEqual(["library"]);
    expect(retry!.textContent!.trim()).toBe("Erneut versuchen");
    expect(retry!.getAttribute("variant")).toBe("primary");
    setLanguage("en");
    el.requestUpdate();
    await tick();
    expect(emptyOf(el)!.shadowRoot!.querySelector("[data-headline]")!.textContent!.trim()).toBe("The saved edit could not be loaded");
  });

  it("Erneut versuchen asks again and opens the engine on the stored edit once it answers", async () => {
    const { el, failing, calls } = await rig();
    const asked = (): number => calls.filter((c) => c === "artframe_studio/library/get_edit").length;
    expect(asked()).toBe(1);
    emptyOf(el)!.querySelector<HTMLElement>("af-button")!.click();
    await tick();
    expect(asked()).toBe(2);
    expect(el.shadowRoot!.querySelector("#app")).toBeNull();
    expect(emptyOf(el)).not.toBeNull();
    failing.on = false;
    emptyOf(el)!.querySelector<HTMLElement>("af-button")!.click();
    await tick();
    expect(asked()).toBe(3);
    expect(el.shadowRoot!.querySelector("#app")).not.toBeNull();
    expect(emptyOf(el)).toBeNull();
    expect(calls).not.toContain("artframe_studio/library/save_edit");
  });
});
