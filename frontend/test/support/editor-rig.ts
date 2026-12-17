import { vi } from "vitest";
import type { FrameEntry } from "../../src/api/contract";
import { mountStudio, studioMarkup, type StudioApi, type StudioHost } from "../../src/editor/engine";
import { defaultRecipe, type Recipe, type RecipeV2 } from "../../src/editor/recipe";
import { studioTargets } from "../../src/editor/targets";
import { setLanguage } from "../../src/i18n";

/** Drive the event loop a few turns so the image load and the deferred work settle. */
export const settle = async (n = 6): Promise<void> => {
  for (let i = 0; i < n; i += 1) await new Promise((ok) => setTimeout(ok, 0));
};

const frames = [{ info: { device_id: "P", name: "Büro links", mounting: 0, mat_percent: 0 } }, { info: { device_id: "L", name: "Flur", mounting: 90, mat_percent: 0 } }] as unknown as FrameEntry[];

export interface RigOptions {
  /** Size of the decoded display copy (what the stage works on). */
  natural?: [number, number];
  /** Size of the original photo. */
  orig?: [number, number];
  recipe?: Recipe;
  /** Target ids ticked for sending. */
  forIds?: string[];
  showing?: boolean;
  save?: StudioHost["save"];
  latest?: StudioHost["latest"];
  send?: StudioHost["send"];
}

export interface Rig {
  root: ShadowRoot;
  api: StudioApi;
  area: HTMLElement;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the debug hooks are an untyped record
  d: Record<string, any>;
  saves: RecipeV2[];
  sends: string[][];
  discarded: Recipe[];
  $: (q: string) => HTMLElement;
}

/** The engine mounted in happy-dom with a decoded picture; call `stubStudioEnvironment` in beforeEach. */
export async function mountRig(o: RigOptions = {}): Promise<Rig> {
  const [nw, nh] = o.natural ?? [400, 300];
  const [ow, oh] = o.orig ?? [nw, nh];
  vi.stubGlobal(
    "Image",
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = nw;
      naturalHeight = nh;
      decoding = "";
      crossOrigin = "";
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  const host = document.createElement("div");
  document.body.append(host);
  const root = host.attachShadow({ mode: "open" });
  const tpl = document.createElement("template");
  tpl.innerHTML = studioMarkup();
  root.append(tpl.content);
  const { targets, active } = studioTargets(frames, o.forIds ?? [], { width: ow, height: oh });
  const saves: RecipeV2[] = [];
  const sends: string[][] = [];
  const discarded: Recipe[] = [];
  const api = mountStudio({
    root,
    id: "i",
    title: "Lichtung",
    src: "x.jpg",
    origW: ow,
    origH: oh,
    targets,
    target: active,
    showing: o.showing ?? false,
    recipe: o.recipe ?? defaultRecipe(),
    draft: null,
    rev: 0,
    save:
      o.save ??
      (async (v2) => {
        saves.push(v2);
        return saves.length;
      }),
    latest: o.latest ?? (async () => ({ recipe: defaultRecipe(), rev: 1, by: null })),
    send:
      o.send ??
      (async (ids) => {
        sends.push(ids);
      }),
    close() {},
    discarded: (r) => discarded.push(r),
    openFrame() {},
  });
  await settle();
  return { root, api, area: root.querySelector("#bezelArea")!, d: api.debug, saves, sends, discarded, $: (q) => root.querySelector<HTMLElement>(q)! };
}

/** Layout getters and observers happy-dom lacks; undone by `vi.unstubAllGlobals` and a body reset. */
export function stubStudioEnvironment(): void {
  setLanguage("de");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => 1000 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 700 });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
}

/** A promise settled from outside, for a save or send that answers when the test says. */
export function deferred<T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Press the button of the open dialog with that label. */
export function pressDialog(root: ShadowRoot, label: string): void {
  const b = [...root.querySelectorAll("af-dialog af-button")].find((x) => x.textContent === label);
  if (!b) throw new Error(`no dialog button "${label}"`);
  (b as HTMLElement).click();
}

/** A pointer event on the stage (or a handle inside it), as a finger or a mouse sends it. */
export function pointer(el: Element, type: "pointerdown" | "pointermove" | "pointerup", id: number, x: number, y: number, pointerType: "touch" | "mouse" = "touch"): void {
  el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, pointerType, button: 0, bubbles: true }));
}

/** A key pressed while the stage has the focus. */
export function stageKey(rig: Pick<Rig, "area">, key: string, init: KeyboardEventInit = {}): void {
  rig.area.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true, ...init }));
}

/** A 400 x 300 display copy of a 1600 x 1200 original (the stage may zoom to 400 %), opened with fake timers running. */
export async function mountZoomable(): Promise<Rig> {
  const rig = await mountRig({ natural: [400, 300], orig: [1600, 1200] });
  vi.useFakeTimers();
  return rig;
}

/** The active crop's centre in O px and its zoom over fill. */
export function cropOf(r: Pick<Rig, "d">): { c: [number, number]; z: number } {
  const sol = r.d.solve();
  return { c: sol.c, z: sol.s / sol.sFill0 };
}

/** A WebGL context that accepts every call and remembers it; creating a handle gives a new object. */
export function fakeGl(): { gl: unknown; calls: string[] } {
  const calls: string[] = [];
  const gl = new Proxy(
    {},
    {
      get: (_t, name: string) => {
        if (/^[A-Z0-9_]+$/.test(name)) return 1;
        if (name === "getShaderParameter") return () => true;
        if (name === "getExtension") return () => ({ loseContext: () => calls.push("loseContext") });
        return (...a: unknown[]) => {
          calls.push(name === "texImage2D" ? `texImage2D:${a[3] === 256 ? "lut" : "photo"}` : name);
          return {};
        };
      },
    },
  );
  return { gl, calls };
}
