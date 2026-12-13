// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameEntry } from "../../src/api/contract";
import "../../src/editor/strings";
import { mountStudio, slotView, studioMarkup } from "../../src/editor/engine";
import { defaultRecipe } from "../../src/editor/recipe";
import { studioTargets } from "../../src/editor/targets";
import { setLanguage } from "../../src/i18n";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

const tick = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};
const frame = { info: { device_id: "A", name: "Büro links", mounting: 0, mat_percent: 0 } } as unknown as FrameEntry;

function mount(showing: boolean) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1000 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 700 });
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const tpl = document.createElement("template");
  tpl.innerHTML = studioMarkup();
  root.append(tpl.content);
  const { targets, active } = studioTargets([frame], ["A"]);
  const order: string[] = [];
  const send = vi.fn(async (ids: string[]) => void order.push(`send:${ids.join(",")}`));
  const save = vi.fn(async () => (order.push("save"), 1));
  const api = mountStudio({
    root,
    id: "i",
    title: "Lichtung",
    src: "x.jpg",
    origW: 400,
    origH: 300,
    targets,
    target: active,
    showing,
    recipe: defaultRecipe(),
    draft: null,
    rev: 0,
    save,
    latest: async () => ({ recipe: defaultRecipe(), rev: 1, by: null }),
    send,
    close() {},
    discarded() {},
    openFrame() {},
  });
  return { root, send, save, order, api };
}
const shown = (root: ShadowRoot, id: string): boolean => !(root.querySelector(id) as HTMLElement).hidden;

describe("editor opened from a frame: saving is showing", () => {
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

  it("shows one primary action that saves, then sends to that frame, and no quiet save", async () => {
    const { root, send, order, api } = mount(true);
    await tick();
    (api.debug as { setAngle: (v: number) => void }).setAngle(2);
    expect(shown(root, "#btnSaveMain")).toBe(true);
    expect(root.querySelector("#btnSaveMain")!.textContent).toBe("Speichern und zeigen");
    expect(shown(root, "#btnSend")).toBe(false);
    expect(shown(root, "#btnSave")).toBe(false);
    expect(shown(root, "#saveState")).toBe(false);
    (root.querySelector("#btnSaveMain") as HTMLElement).click();
    await tick();
    (root.querySelector('.popover [data-a="send"]') as HTMLElement).click();
    await tick();
    expect(order).toEqual(["save", "send:A"]);
    expect(send).toHaveBeenCalledWith(["A"]);
  });

  it("outside a frame the studio keeps the split send and the quiet save", async () => {
    const { root } = mount(false);
    await tick();
    expect(shown(root, "#btnSend")).toBe(true);
    expect(shown(root, "#btnSaveMain")).toBe(false);
    expect(root.querySelector("#btnSaveMain")!.textContent).toBe("Speichern");
    expect(slotView("dirty", 1)).toMatchObject({ save: true, main: "send" });
    expect(slotView("dirty", 1, true)).toEqual({ save: false, pick: false, status: false, main: "show", busy: false });
    expect(slotView("dirty", 0, true)).toMatchObject({ pick: true, main: "save" });
  });
});
