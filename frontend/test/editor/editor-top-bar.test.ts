// @vitest-environment happy-dom
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/editor/strings";
import { mountStudio, studioMarkup } from "../../src/editor/engine";
import { defaultRecipe } from "../../src/editor/recipe";
import { studioTargets } from "../../src/editor/targets";
import { setLanguage } from "../../src/i18n";
import { readFlatCss } from "../support/css-text";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

const tick = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};
const css = readFlatCss(join(__dirname, "../../src/editor"), "studio.css");

let size = { w: 390, h: 844 };
function mount(w: number, h: number) {
  size = { w, h };
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => size.w });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => size.h });
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const tpl = document.createElement("template");
  tpl.innerHTML = studioMarkup();
  root.append(tpl.content);
  const { targets, active } = studioTargets([], []);
  const api = mountStudio({
    root,
    id: "i",
    title: "Lichtung auf Endor",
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
    send: async () => undefined,
    close() {},
    discarded() {},
    openFrame() {},
  });
  return { root, api };
}

describe("editor: the 320 px top bar", () => {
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

  it("hides undo and redo in the top bar only on a short phone narrower than 360 px", () => {
    expect(mount(320, 568).root.querySelector("#app")!.hasAttribute("data-tiny")).toBe(true);
    expect(mount(390, 664).root.querySelector("#app")!.hasAttribute("data-tiny")).toBe(false);
    expect(mount(320, 844).root.querySelector("#app")!.hasAttribute("data-tiny")).toBe(false);
    expect(css).toMatch(/#app\[data-size="narrow"\]\[data-short\]\[data-tiny\] \.undo-group \{ display: none; \}/);
  });

  it("keeps the format meta line in the short layout", () => {
    expect(css).not.toMatch(/\[data-short\] \.c-title \.fmt \{ display: none/);
  });

  it("offers undo in the more menu once there is something to undo", async () => {
    const { root, api } = mount(320, 568);
    await tick();
    const rows = (): string[] => [...root.querySelectorAll("af-list-item")].map((e) => e.textContent!.trim());
    (api.debug as { moreMenu: () => void }).moreMenu();
    expect(rows().some((t) => t.startsWith("Rückgängig"))).toBe(false);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    (api.debug as { setAngle: (v: number) => void }).setAngle(2);
    (api.debug as { moreMenu: () => void }).moreMenu();
    expect(rows().some((t) => t.startsWith("Rückgängig: Begradigen"))).toBe(true);
  });
});

describe("editor: a typable value is a value field, not a red link", () => {
  it("renders the value line as the shared value field in the console height and ink", () => {
    expect(css).toMatch(/\.c-vl af-field\.v \{[^}]*--af-value-font: var\(--af-type-ui-strong\);[^}]*--af-value-h: var\(--c-h\);/);
    expect(css).not.toMatch(/--af-link-color: var\(--af-text\)/);
  });
});

describe("editor: the narrow header help mark", () => {
  it("sits on the title line, not under the format", () => {
    expect(css).toMatch(/\[data-size="narrow"\] \.c-title \{ display: grid;/);
    expect(css).toMatch(/\[data-size="narrow"\] \.c-title af-help \{ grid-area: 1 \/ 2; \}/);
    expect(css).not.toMatch(/\[data-size="narrow"\] \.c-title \{ flex-direction: column/);
  });
});
