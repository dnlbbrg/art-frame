// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameEntry } from "../../src/api/contract";
import "../../src/components/af-thumb";
import "../../src/editor/strings";
import { mountStudio, studioMarkup } from "../../src/editor/engine";
import { defaultRecipe } from "../../src/editor/recipe";
import { studioTargets } from "../../src/editor/targets";
import { setLanguage } from "../../src/i18n";

vi.mock("../../src/editor/gl", async (orig) => ({ ...(await orig<typeof import("../../src/editor/gl")>()), analyseTilt: () => ({ found: false, angle: 0 }) }));

const tick = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};
const frames = [{ info: { device_id: "P", name: "Büro links", mounting: 0, mat_percent: 0 } }, { info: { device_id: "L", name: "Flur", mounting: 90, mat_percent: 0 } }] as unknown as FrameEntry[];

interface Debug {
  S: { rec: { q: number; fh: boolean; fv: boolean; fit: string; bg: string; crops: Record<string, { ar?: string }> }; target: string; guide: string };
  setTool: (t: string) => void;
  setItem: (id: string) => void;
  targetPicker: () => void;
}

function mount(forIds: string[] = []) {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1000 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 700 });
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const tpl = document.createElement("template");
  tpl.innerHTML = studioMarkup();
  root.append(tpl.content);
  const { targets, active } = studioTargets(frames, forIds, { width: 300, height: 400 });
  const api = mountStudio({
    root,
    id: "i",
    title: "Lichtung",
    src: "x.jpg",
    origW: 300,
    origH: 400,
    targets,
    target: active,
    showing: false,
    recipe: defaultRecipe(),
    draft: null,
    rev: 0,
    save: async () => 1,
    latest: async () => ({ recipe: defaultRecipe(), rev: 1, by: null }),
    send: async () => {},
    close() {},
    discarded() {},
    openFrame() {},
  });
  return { root, d: api.debug as unknown as Debug };
}
const tile = (root: ShadowRoot, seg: string, v: string): HTMLElement & { selected: boolean } => root.querySelector(`#${seg} [data-v="${v}"]`) as HTMLElement & { selected: boolean };
const picked = (root: ShadowRoot, seg: string): string[] => [...root.querySelectorAll<HTMLElement & { selected: boolean }>(`#${seg} af-thumb`)].filter((t) => t.selected).map((t) => t.dataset.v!);

describe("level-3 tools are picture tiles that show their result", () => {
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
        naturalWidth = 300;
        naturalHeight = 400;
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

  it("Drehen offers the four turns by name and a tile turns to exactly that quarter", async () => {
    const { root, d } = mount();
    await tick();
    d.setTool("crop");
    d.setItem("rotate");
    const tiles = [...root.querySelectorAll<HTMLElement>("#rotSeg af-thumb")];
    expect(tiles.map((t) => t.getAttribute("label"))).toEqual(["Original", "90° rechts", "180°", "90° links"]);
    expect(tiles.every((t) => t.querySelector("[slot=media] img"))).toBe(true);
    tile(root, "rotSeg", "3").click();
    expect(d.S.rec.q).toBe(3);
    expect(tile(root, "rotSeg", "3").selected).toBe(true);
    tile(root, "rotSeg", "2").click();
    expect(d.S.rec.q).toBe(2);
    tile(root, "rotSeg", "0").click();
    expect(d.S.rec.q).toBe(0);
    expect(root.querySelector("#cAct [data-rst]:not([hidden])")).toBeNull();
  });

  it("Spiegeln has two independent toggles that mark themselves", async () => {
    const { root, d } = mount();
    await tick();
    d.setTool("crop");
    d.setItem("flip");
    tile(root, "flipSeg", "h").click();
    expect(d.S.rec.fh).toBe(true);
    expect(tile(root, "flipSeg", "h").selected).toBe(true);
    expect(tile(root, "flipSeg", "v").selected).toBe(false);
    tile(root, "flipSeg", "v").click();
    expect(d.S.rec.fv).toBe(true);
    tile(root, "flipSeg", "h").click();
    expect(d.S.rec.fh).toBe(false);
    expect(tile(root, "flipSeg", "h").selected).toBe(false);
  });

  it("under Füllen, Hintergrund and Seitenverhältnis stay choosable, say why and switch to Einpassen", async () => {
    const { root, d } = mount();
    await tick();
    d.setTool("finish");
    d.setItem("bg");
    expect(d.S.rec.fit).toBe("cover");
    expect(root.querySelector("#bgNote")!.textContent).toContain("Einpassen");
    expect(root.querySelectorAll("#bgSeg af-thumb")).toHaveLength(4);
    expect(picked(root, "bgSeg")).toEqual([]);
    tile(root, "bgSeg", "black").click();
    expect(d.S.rec.fit).toBe("contain");
    expect(d.S.rec.bg).toBe("black");
    expect(root.querySelector("#bgNote")).toBeNull();
    d.setItem("fit");
    tile(root, "fitSeg", "cover").click();
    expect(d.S.rec.fit).toBe("cover");
    d.setItem("aspect");
    expect(root.querySelector("#aspectNote")).not.toBeNull();
    expect(picked(root, "shapeSeg")).toEqual([]);
    tile(root, "shapeSeg", "original").click();
    expect(d.S.rec.fit).toBe("contain");
    expect(d.S.rec.crops["3:4"]!.ar).toBe("original");
    expect(root.querySelector("#aspectNote")).toBeNull();
  });

  it("Ausrichtung shows both formats as tiles and a tile switches the crop being edited", async () => {
    const { root, d } = mount();
    await tick();
    d.setTool("finish");
    d.setItem("mount");
    expect(root.querySelector("#mountNote")!.textContent).toBe("Hoch- und Querformat haben je einen eigenen Zuschnitt.");
    expect(tile(root, "mountSeg", "3:4").getAttribute("label")).toBe("Hochformat");
    expect(tile(root, "mountSeg", "3:4").selected).toBe(true);
    tile(root, "mountSeg", "4:3").click();
    await tick();
    expect(d.S.target).toBe("landscape");
    expect(tile(root, "mountSeg", "4:3").selected).toBe(true);
  });

  it("Rahmen wählen groups frames by format, names the crop being edited and says what Speichern does", async () => {
    const { root, d } = mount();
    await tick();
    d.targetPicker();
    const p = root.querySelector(".tpick")!;
    expect(p.querySelector("h2")!.textContent).toBe("Rahmen wählen");
    const groups = [...p.querySelectorAll<HTMLElement>(".tp-g")];
    expect(groups.map((g) => g.querySelector(".tp-gn")!.textContent!.replace(/\s+/g, " "))).toEqual(["Hochformat 3 : 4", "Querformat 4 : 3"]);
    expect(groups.map((g) => [...g.querySelectorAll(".tp-row")].map((r) => r.getAttribute("data-id")))).toEqual([["P"], ["L"]]);
    expect(p.textContent).not.toMatch(/gemeinsamer Zuschnitt|Senden an/);
    expect(groups[0]!.querySelector(".tp-ge")!.textContent).toBe("Zuschnitt wird bearbeitet");
    expect((groups[0]!.querySelector(".tp-edit") as HTMLElement).hidden).toBe(true);
    expect((groups[1]!.querySelector(".tp-edit") as HTMLElement).hidden).toBe(false);
    expect(p.querySelector("#tpFoot")!.textContent).toBe("Nichts angekreuzt: Speichern legt das Bild nur in die Bibliothek.");
    (groups[1]!.querySelector(".tp-edit") as HTMLElement).click();
    await tick();
    expect(d.S.target).toBe("landscape");
    expect(groups[1]!.querySelector(".tp-ge")!.textContent).toBe("Zuschnitt wird bearbeitet");
    expect(groups[0]!.querySelector(".tp-ge")!.textContent).toBe("");
  });

  it("ticking a frame updates the foot to the count", async () => {
    const { root, d } = mount(["P"]);
    await tick();
    d.targetPicker();
    expect(root.querySelector("#tpFoot")!.textContent).toBe("Senden schickt das Bild an 1 Rahmen.");
  });
});
