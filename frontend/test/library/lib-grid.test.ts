// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { VIRTUAL_THRESHOLD } from "../../src/views/library/logic";
import type { GridItem, LibGrid } from "../../src/views/library/lib-grid";
import type { UploadJob } from "../../src/views/library/uploads";
import { setLanguage } from "../../src/i18n";

beforeAll(async () => {
  // happy-dom has no layout: a no-op observer keeps the grid on its fallback width and viewport.
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  await import("../../src/views/library/lib-grid");
});

const image = (n: number): ImageEntry =>
  ({ id: `img-${n}`, title: `Bild ${n}`, albums: [], focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", trashed_at: null, thumb_url: "", width: 1200, height: 1600 }) as unknown as ImageEntry;
const items = (count: number): GridItem[] => Array.from({ length: count }, (_, i) => ({ kind: "image", key: `img-${i}`, image: image(i) }));

async function mount(count: number): Promise<LibGrid> {
  const grid = document.createElement("lib-grid") as LibGrid;
  grid.items = items(count);
  document.body.append(grid);
  await grid.updateComplete;
  return grid;
}
const cells = (grid: LibGrid): HTMLElement[] => [...(grid.shadowRoot?.querySelectorAll<HTMLElement>(".cell[data-key]") ?? [])];
const cellOf = (grid: LibGrid, key: string): HTMLElement => grid.shadowRoot!.querySelector<HTMLElement>(`.cell[data-key="${key}"]`)!;
const tile = (grid: LibGrid, key: string): HTMLElement => cellOf(grid, key).querySelector<HTMLElement>("af-thumb.tile")!;

afterEach(() => document.body.replaceChildren());

describe("lib-grid windowing", () => {
  it("renders every tile of a small library", async () => {
    const grid = await mount(VIRTUAL_THRESHOLD);
    expect(cells(grid)).toHaveLength(VIRTUAL_THRESHOLD);
  });

  it("renders only a window of a large library, starting at the first tile", async () => {
    const grid = await mount(2000);
    const keys = cells(grid).map((c) => c.dataset.key);
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.length).toBeLessThan(200);
    expect(keys[0]).toBe("img-0");
  });
});

describe("lib-grid selection", () => {
  it("selects the range between the anchor and a shift click, in either direction", async () => {
    const grid = await mount(20);
    const picked: Set<string>[] = [];
    grid.addEventListener("lib-select", (e) => picked.push((e as CustomEvent<Set<string>>).detail));
    tile(grid, "img-3").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, ctrlKey: true }));
    expect([...picked.at(-1)!]).toEqual(["img-3"]);
    tile(grid, "img-6").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, shiftKey: true }));
    expect([...picked.at(-1)!].sort()).toEqual(["img-3", "img-4", "img-5", "img-6"]);
    grid.selected = new Set();
    tile(grid, "img-8").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, ctrlKey: true }));
    tile(grid, "img-5").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, shiftKey: true }));
    expect([...picked.at(-1)!].sort()).toEqual(["img-5", "img-6", "img-7", "img-8"]);
  });

  it("toggles a tile on a plain click in selection mode: a press does not capture the pointer", async () => {
    const grid = await mount(5);
    grid.selecting = true;
    await grid.updateComplete;
    const surface = grid.shadowRoot!.querySelector<HTMLElement>(".surface")!;
    const captured: number[] = [];
    surface.setPointerCapture = (id: number) => void captured.push(id);
    const picked: Set<string>[] = [];
    grid.addEventListener("lib-select", (e) => picked.push((e as CustomEvent<Set<string>>).detail));
    const target = tile(grid, "img-2");
    target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true, pointerId: 7, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 }));
    target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, composed: true, pointerId: 7, pointerType: "mouse", button: 0, clientX: 10, clientY: 10 }));
    // A captured pointer retargets the click to the surface in real browsers, so the tile never sees it.
    expect(captured).toEqual([]);
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect([...picked.at(-1)!]).toEqual(["img-2"]);
  });

  it("opens an image on a plain click when nothing is selected", async () => {
    const grid = await mount(5);
    let opened = "";
    grid.addEventListener("lib-open", (e) => (opened = (e as CustomEvent<string>).detail));
    tile(grid, "img-2").dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect(opened).toBe("img-2");
  });
});

describe("a quick click that slides a little while choosing pictures", () => {
  const box = (el: HTMLElement, left: number): void => {
    el.getBoundingClientRect = () => new DOMRect(left, 0, 100, 160);
  };
  const point = (type: string, x: number): PointerEvent => new PointerEvent(type, { bubbles: true, composed: true, pointerId: 7, pointerType: "mouse", button: 0, clientX: x, clientY: 50 });

  async function choosing(): Promise<{ grid: LibGrid; picked: Set<string>[] }> {
    const grid = await mount(6);
    grid.selecting = true;
    grid.selected = new Set(["img-4", "img-5"]);
    await grid.updateComplete;
    grid.shadowRoot!.querySelector<HTMLElement>(".surface")!.setPointerCapture = () => undefined;
    const picked: Set<string>[] = [];
    grid.addEventListener("lib-select", (e) => picked.push((e as CustomEvent<Set<string>>).detail));
    return { grid, picked };
  }

  it("stays a click while the pointer is on the picture, and the next click adds it", async () => {
    const { grid, picked } = await choosing();
    const target = tile(grid, "img-0");
    box(cellOf(grid, "img-0"), 0);
    target.dispatchEvent(point("pointerdown", 20));
    target.dispatchEvent(point("pointermove", 60));
    target.dispatchEvent(point("pointerup", 60));
    expect(picked).toHaveLength(0);
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect([...picked.at(-1)!].sort()).toEqual(["img-0", "img-4", "img-5"]);
  });

  it("draws a selection frame once the pointer leaves the picture, and keeps what was chosen", async () => {
    const { grid, picked } = await choosing();
    const target = tile(grid, "img-0");
    box(cellOf(grid, "img-0"), 0);
    target.dispatchEvent(point("pointerdown", 20));
    target.dispatchEvent(point("pointermove", 130));
    expect(picked.length).toBeGreaterThan(0);
    expect([...picked.at(-1)!]).toEqual(expect.arrayContaining(["img-4", "img-5"]));
  });

  it("lets a chosen picture lift only after a clear pull", async () => {
    const { grid } = await choosing();
    grid.dropAt = () => null;
    await grid.updateComplete;
    let lifts = 0;
    grid.addEventListener("lib-dragging", (e) => (lifts += (e as CustomEvent<boolean>).detail ? 1 : 0));
    const target = tile(grid, "img-4");
    target.dispatchEvent(point("pointerdown", 20));
    window.dispatchEvent(point("pointermove", 32));
    expect(lifts).toBe(0);
    window.dispatchEvent(point("pointermove", 60));
    expect(lifts).toBe(1);
    window.dispatchEvent(point("pointerup", 60));
  });

  it("asks for the thumbnail: the tile names its own width", async () => {
    const { grid } = await choosing();
    expect(tile(grid, "img-0").getAttribute("sizes")).toBe(`${Math.ceil(Number.parseFloat(cellOf(grid, "img-0").style.width))}px`);
  });
});

describe("lib-grid upload jobs", () => {
  it("names a failed file once and states the reason once, on wide and narrow grids", async () => {
    const { setLanguage } = await import("../../src/i18n");
    await import("../../src/views/library/strings");
    setLanguage("de");
    const { UploadQueue } = await import("../../src/views/library/uploads");
    const queue = new UploadQueue({ upload: () => new Promise(() => {}) });
    const [job] = queue.addFiles([{ name: "doc.pdf", size: 10, type: "application/pdf" } as File], null);
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.items = [{ kind: "job", key: "job:1", job: job! }];
    document.body.append(grid);
    await grid.updateComplete;
    const text = (sel: string): string => grid.shadowRoot!.querySelector(sel)?.textContent?.replace(/\s+/g, "").trim() ?? "";
    expect(text(".caption")).toBe("doc.pdf");
    expect(text(".fail .msg")).toBe("Dateitypwirdnichtunterstützt");
    expect(grid.shadowRoot!.querySelector(".fail .file")).toBeNull();
    // narrow grids hide captions, so the failure panel names the file
    grid.narrow = true;
    await grid.updateComplete;
    expect(text(".fail .file")).toBe("doc.pdf");
    expect(text(".fail .msg")).toBe("Dateitypwirdnichtunterstützt");
  });

  for (const [code, retry] of [
    ["invalid_image", false],
    ["too_large", false],
    ["too_many_pixels", false],
    ["unreadable", false],
    ["no_file", false],
    ["unknown_album", false],
    ["other", true],
  ] as const) {
    it(`offers a retry button for a ${code} upload: ${retry}`, async () => {
      const grid = document.createElement("lib-grid") as LibGrid;
      const job = { id: 1, kind: "upload", title: "a", fileName: "a.jpg", state: "error", progress: 0, preview: "", problem: { code }, image: null, albumId: null } as const;
      grid.items = [{ kind: "job", key: "job:1", job }];
      document.body.append(grid);
      await grid.updateComplete;
      expect(grid.shadowRoot!.querySelectorAll(".fail af-button")).toHaveLength(retry ? 2 : 1);
    });
  }

  for (const [code, albumId, buttons] of [
    ["unknown_album", "gone", ["Ohne Album", "Entfernen"]],
    ["unknown_album", null, ["Entfernen"]],
    ["no_file", "gone", ["Entfernen"]],
  ] as const) {
    it(`offers the library for a ${code} upload into album ${albumId}: ${buttons.join(", ")}`, async () => {
      const { setLanguage } = await import("../../src/i18n");
      await import("../../src/views/library/strings");
      setLanguage("de");
      const grid = document.createElement("lib-grid") as LibGrid;
      const job = { id: 7, kind: "upload", title: "a", fileName: "a.jpg", state: "error", progress: 0, preview: "", problem: { code }, image: null, albumId } as const;
      grid.items = [{ kind: "job", key: "job:7", job }];
      document.body.append(grid);
      await grid.updateComplete;
      const actions: unknown[] = [];
      grid.addEventListener("lib-job", (e) => actions.push((e as CustomEvent).detail));
      const found = [...grid.shadowRoot!.querySelectorAll<HTMLElement>(".fail af-button")];
      expect(found.map((b) => b.textContent?.trim())).toEqual(buttons);
      found[0]!.click();
      expect(actions).toEqual([{ action: buttons.length > 1 ? "library" : "remove", id: 7 }]);
    });
  }

  it("offers the library as an icon button on a phone tile", async () => {
    const { setLanguage } = await import("../../src/i18n");
    await import("../../src/views/library/strings");
    setLanguage("de");
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.narrow = true;
    const job = { id: 8, kind: "upload", title: "a", fileName: "a.jpg", state: "error", progress: 0, preview: "", problem: { code: "unknown_album" }, image: null, albumId: "gone" } as const;
    grid.items = [{ kind: "job", key: "job:8", job }];
    document.body.append(grid);
    await grid.updateComplete;
    const actions: unknown[] = [];
    grid.addEventListener("lib-job", (e) => actions.push((e as CustomEvent).detail));
    const icons = [...grid.shadowRoot!.querySelectorAll<HTMLElement>(".fail af-icon-button")];
    expect(icons.map((b) => b.getAttribute("label"))).toEqual(["Ohne Album", "Entfernen"]);
    icons[0]!.click();
    expect(actions).toEqual([{ action: "library", id: 8 }]);
    setLanguage("en");
  });
});

describe("lib-grid reads no layout while it renders", () => {
  /** A resize observer the test fires by hand, as the browser does after layout. */
  let observers: { cb: ResizeObserverCallback; targets: Element[] }[] = [];
  let saved: typeof ResizeObserver;
  beforeAll(() => {
    saved = globalThis.ResizeObserver;
  });
  afterEach(() => {
    globalThis.ResizeObserver = saved;
    observers = [];
    vi.restoreAllMocks();
  });
  const fakeObserver = (): void => {
    globalThis.ResizeObserver = class {
      private readonly entry: { cb: ResizeObserverCallback; targets: Element[] };
      constructor(cb: ResizeObserverCallback) {
        this.entry = { cb, targets: [] };
        observers.push(this.entry);
      }
      observe(el: Element): void {
        this.entry.targets.push(el);
      }
      unobserve(): void {}
      disconnect(): void {
        this.entry.targets = [];
      }
    } as unknown as typeof ResizeObserver;
  };

  async function mountInScroller(count: number): Promise<{ grid: LibGrid; scroller: HTMLElement }> {
    const scroller = document.createElement("div");
    scroller.style.overflowY = "auto";
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.items = items(count);
    scroller.append(grid);
    document.body.append(scroller);
    return { grid, scroller };
  }

  it("the first render forces no layout and no style pass; the first resize observation finds the scroller and measures", async () => {
    fakeObserver();
    const rects = vi.spyOn(Element.prototype, "getBoundingClientRect");
    const styles = vi.spyOn(window, "getComputedStyle");
    const { grid, scroller } = await mountInScroller(300);
    const listen = vi.spyOn(scroller, "addEventListener");
    await grid.updateComplete;
    expect(rects).not.toHaveBeenCalled();
    expect(styles).not.toHaveBeenCalled();
    expect(observers).toHaveLength(1);
    // the browser reports the surface's size after layout: only now the scroller is looked up
    observers[0]!.cb([], {} as ResizeObserver);
    expect(styles).toHaveBeenCalled();
    expect(rects).toHaveBeenCalled();
    expect(listen).toHaveBeenCalledWith("scroll", expect.any(Function), { passive: true });
    expect(observers[0]!.targets, "WebKit logs a loop for a target above the one being delivered: observed from the next frame").not.toContain(scroller);
    await vi.waitFor(() => expect(observers[0]!.targets).toContain(scroller));
  });

  it("an item update renders from the last measured position, without reading layout", async () => {
    fakeObserver();
    const { grid } = await mountInScroller(300);
    await grid.updateComplete;
    observers[0]!.cb([], {} as ResizeObserver);
    await grid.updateComplete;
    const rects = vi.spyOn(Element.prototype, "getBoundingClientRect");
    grid.items = items(400);
    await grid.updateComplete;
    expect(rects).not.toHaveBeenCalled();
    expect(cells(grid).length).toBeGreaterThan(0);
  });

  it("a grid moved back into the page observes its sizes again", async () => {
    fakeObserver();
    const { grid, scroller } = await mountInScroller(10);
    await grid.updateComplete;
    observers[0]!.cb([], {} as ResizeObserver);
    grid.remove();
    expect(observers[0]!.targets).toEqual([]);
    scroller.append(grid);
    expect(observers[0]!.targets.length).toBeGreaterThan(0);
    // and finds its scroller again on the next observation
    const listen = vi.spyOn(scroller, "addEventListener");
    observers[0]!.cb([], {} as ResizeObserver);
    expect(listen).toHaveBeenCalledWith("scroll", expect.any(Function), { passive: true });
  });
});

describe("lib-grid failed upload tile: its buttons fit a phone tile (390)", () => {
  const failed = (code: "other" | "too_large", fileName = "Foto 1.png"): GridItem => ({
    kind: "job",
    key: "job-1",
    job: { id: 1, kind: "upload", title: "Foto 1", fileName, state: "error", progress: 0, preview: "", problem: { code }, image: null, albumId: null } as UploadJob,
  });
  async function failTile(narrow: boolean, code: "other" | "too_large", fileName?: string): Promise<{ grid: LibGrid; fail: HTMLElement }> {
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.narrow = narrow;
    grid.items = [failed(code, fileName)];
    document.body.append(grid);
    await grid.updateComplete;
    return { grid, fail: grid.shadowRoot!.querySelector<HTMLElement>('.cell[data-key="job-1"] .fail')! };
  }
  afterEach(() => setLanguage("en"));

  it.each([
    ["de", "other", ["Erneut versuchen", "Entfernen"]],
    ["de", "too_large", ["Entfernen"]],
    ["en", "other", ["Try again", "Remove"]],
    ["en", "too_large", ["Remove"]],
  ] as const)("%s, %s problem: icon buttons on a phone, named by their tooltip, the message stays in the open", async (lang, code, names) => {
    setLanguage(lang);
    const { grid, fail } = await failTile(true, code);
    const icons = [...fail.querySelectorAll(".btns af-icon-button")];
    expect(icons.map((b) => b.getAttribute("label"))).toEqual(names);
    expect(fail.querySelectorAll(".btns af-button")).toHaveLength(0);
    expect(fail.querySelector(".msg")?.textContent?.trim()).toBeTruthy();
    const actions: string[] = [];
    grid.addEventListener("lib-job", (e) => actions.push((e as CustomEvent<{ action: string }>).detail.action));
    for (const b of icons) (b as HTMLElement).click();
    expect(actions).toEqual(code === "other" ? ["retry", "remove"] : ["remove"]);
  });

  it.each([
    ["de", "other", ["Erneut versuchen", "Entfernen"]],
    ["en", "too_large", ["Remove"]],
  ] as const)("%s, %s problem: text buttons on a wide tile", async (lang, code, names) => {
    setLanguage(lang);
    const { fail } = await failTile(false, code);
    expect([...fail.querySelectorAll(".btns af-button")].map((b) => b.textContent?.trim())).toEqual(names);
    expect(fail.querySelectorAll(".btns af-icon-button")).toHaveLength(0);
  });

  it("keeps the button row and each button inside the tile", async () => {
    const { LibGrid: Ctor } = await import("../../src/views/library/lib-grid");
    const css = ([Ctor.styles].flat(Infinity) as { cssText?: string }[])
      .map((x) => x.cssText ?? "")
      .join("\n")
      .replace(/\s+/g, " ");
    expect(css).toMatch(/\.fail \.btns \{[^}]*max-width: 100%/);
    expect(css).toMatch(/\.fail \.btns > af-button \{[^}]*max-width: 100%/);
  });

  it("keeps the space where a long file name is cut into its stem and its tail", async () => {
    const { fail } = await failTile(true, "other", "Abendlicht am See.jpg");
    expect(fail.querySelector(".file .tail")?.textContent).toBe(" See.jpg");
    const { LibGrid: Ctor } = await import("../../src/views/library/lib-grid");
    const css = ([Ctor.styles].flat(Infinity) as { cssText?: string }[])
      .map((x) => x.cssText ?? "")
      .join("\n")
      .replace(/\s+/g, " ");
    expect(css).toMatch(/\.file \{[^}]*white-space: pre;/);
  });
});

describe("lib-grid chips", () => {
  it("carries the chip hint in the tile's accessible name and on the chip", async () => {
    const grid = await mount(3);
    grid.chips = new Map([
      ["img-1", { text: "Küche", hint: "Gerade auf Küche" }],
      ["img-2", { text: "Noch 5 Tage" }],
    ]);
    await grid.updateComplete;
    const shown = tile(grid, "img-1");
    await (shown as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(shown.getAttribute("aria-label")).toBe("Bild 1, Gerade auf Küche");
    expect(cellOf(grid, "img-1").querySelector(".chip.frame")!.textContent).toBe("Küche");
    // the name sits in its own span so it can end in an ellipsis next to the lock
    expect(cellOf(grid, "img-1").querySelector(".chip.frame > .name")!.textContent).toBe("Küche");
    expect(cellOf(grid, "img-1").querySelector(".chip.frame")!.getAttribute("title")).toBe("Gerade auf Küche");
    await (tile(grid, "img-2") as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(tile(grid, "img-2").getAttribute("aria-label")).toBe("Bild 2");
    expect(cellOf(grid, "img-2").querySelector(".chip.frame")!.hasAttribute("title")).toBe(false);
  });
});

describe("lib-grid rows and crop hint", () => {
  const sized = (n: number, width: number, height: number): ImageEntry => ({ ...image(n), width, height }) as ImageEntry;
  const frame = (mounting: number, name: string) => ({ info: { device_id: `AA000000000${mounting}`, name, mounting } }) as unknown as import("../../src/api/contract").FrameEntry;
  const both = [frame(0, "Büro"), frame(90, "Sofa")];
  const gridWith = async (list: ImageEntry[], opts: { narrow?: boolean; selected?: string[] } = {}): Promise<LibGrid> => {
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.narrow = opts.narrow ?? false;
    grid.frames = both;
    grid.selected = new Set(opts.selected ?? []);
    grid.items = list.map((im) => ({ kind: "image", key: im.id, image: im }));
    document.body.append(grid);
    await grid.updateComplete;
    return grid;
  };
  const cssText = async (): Promise<string> => {
    const cls = (await import("../../src/views/library/lib-grid")).LibGrid as unknown as { styles: unknown };
    return ([cls.styles].flat(Infinity) as { cssText?: string }[])
      .map((s) => s.cssText ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
  };

  it("draws every row from the row model: cells carry explicit widths that fill the row", async () => {
    const grid = await gridWith([sized(0, 1200, 1600), sized(1, 1600, 1200), sized(2, 1200, 1600), sized(3, 1000, 1000), sized(4, 1200, 1600), sized(5, 1600, 900)]);
    const rows = [...grid.shadowRoot!.querySelectorAll<HTMLElement>(".row")];
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows.slice(0, -1)) {
      const widths = [...row.querySelectorAll<HTMLElement>(".cell")].map((c) => parseFloat(c.style.width));
      expect(widths.every((w) => w > 0)).toBe(true);
    }
  });

  it("says in words on the picture when every frame crops it, and nothing when one frame suits it", async () => {
    setLanguage("de");
    const grid = await gridWith([sized(0, 1200, 1600), sized(1, 1600, 1200), sized(2, 4000, 1000)]);
    const hint = (key: string): Element | null => cellOf(grid, key).querySelector(".chip.cropped");
    expect(hint("img-0")).toBeNull();
    expect(hint("img-1")).toBeNull();
    expect(hint("img-2")?.textContent?.trim()).toBe("Auf allen 2\u00a0Rahmen beschnitten");
    expect(tile(grid, "img-2").getAttribute("label")).toContain("Auf allen 2\u00a0Rahmen beschnitten");
    // no buttons, tooltips or crop guide on the tile any more
    expect(grid.shadowRoot!.querySelector(".fit, .fitwin, af-tooltip")).toBeNull();
  });

  it("shows the hint on the phone without hover or selection, as one word on a slim cell", async () => {
    setLanguage("de");
    const grid = await gridWith([sized(0, 1000, 2000), sized(1, 1200, 1600), sized(2, 4000, 1000)], { narrow: true });
    const hint = (key: string): Element | null => cellOf(grid, key).querySelector(".chip.cropped");
    expect(hint("img-0")?.textContent?.trim()).toBe("Beschnitten");
    expect(hint("img-1")).toBeNull();
    expect(hint("img-2")?.textContent?.trim()).toBe("Auf allen 2\u00a0Rahmen beschnitten");
  });

  it("stacks the hint above the frame chip and leaves the trash without it", async () => {
    const grid = await gridWith([sized(0, 4000, 1000)]);
    grid.chips = new Map([["img-0", { text: "Sofa", hint: "Gerade auf Sofa" }]]);
    await grid.updateComplete;
    const words = [...cellOf(grid, "img-0").querySelectorAll(".foot .words > .chip")].map((c) => c.classList[1]);
    expect(words).toEqual(["cropped", "frame"]);
    grid.trash = true;
    await grid.updateComplete;
    expect(cellOf(grid, "img-0").querySelector(".chip.cropped")).toBeNull();
  });

  it("keeps the selection with the grid: a tile that af-thumb toggled by itself is put back", async () => {
    const grid = await mount(3);
    grid.selecting = true;
    await grid.updateComplete;
    tile(grid, "img-1").click();
    await grid.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect((tile(grid, "img-1") as unknown as { selected: boolean }).selected).toBe(false);
  });

  it("keeps one tab stop in the grid", async () => {
    const grid = await mount(4);
    await new Promise((r) => setTimeout(r, 0));
    const stops = [...grid.shadowRoot!.querySelectorAll<HTMLElement>("af-thumb")].filter((t) => t.tabIndex === 0);
    expect(stops).toHaveLength(1);
    expect(stops[0]).toBe(tile(grid, "img-0"));
  });
});

describe("lib-grid in the trash", () => {
  it("offers restore on each tile only when the user may restore", async () => {
    const grid = await mount(3);
    grid.trash = true;
    await grid.updateComplete;
    const restores = (): number => grid.shadowRoot!.querySelectorAll('af-icon-button[icon="restore"]').length;
    expect(restores()).toBe(3);
    grid.canRestore = false;
    await grid.updateComplete;
    expect(restores()).toBe(0);
    expect(grid.shadowRoot!.querySelectorAll('af-icon-button[icon="send"]').length).toBe(0);
  });
});

describe("lib-grid tile contract", () => {
  type Frame = import("../../src/api/contract").FrameEntry;
  const frame = (n: number, name: string, upload = "supported"): Frame => ({ info: { device_id: `AA00000000${n}`, name, mounting: 0, capabilities: { upload } } }) as unknown as Frame;
  const portrait = (n: number, extra: Partial<ImageEntry> = {}): ImageEntry => ({ ...image(n), ...extra }) as ImageEntry;
  const realMatchMedia = globalThis.matchMedia;
  afterEach(() => {
    globalThis.matchMedia = realMatchMedia;
  });
  /** A touch screen: `(hover: none)` matches. */
  const touchScreen = (): void => {
    globalThis.matchMedia = ((q: string) => ({ matches: q.includes("hover: none"), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia;
  };
  const gridWith = async (frames: Frame[], list: ImageEntry[] = [portrait(0)], opts: { narrow?: boolean; cols?: 3 | 5 } = {}): Promise<LibGrid> => {
    setLanguage("de");
    const grid = document.createElement("lib-grid") as LibGrid;
    grid.frames = frames;
    grid.narrow = opts.narrow ?? false;
    grid.narrowCols = opts.cols ?? 3;
    grid.items = list.map((im) => ({ kind: "image", key: im.id, image: im }));
    document.body.append(grid);
    await grid.updateComplete;
    return grid;
  };
  const hover = async (grid: LibGrid, key = "img-0"): Promise<void> => {
    cellOf(grid, key).dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    await grid.updateComplete;
  };
  const sendButton = (grid: LibGrid, key = "img-0"): HTMLElement | null => cellOf(grid, key).querySelector(".actions af-button.send");
  const menu = (grid: LibGrid, key = "img-0"): (HTMLElement & { items: { id: string; label: string }[] }) | null => cellOf(grid, key).querySelector(".actions af-menu.end");

  it("names the one frame on the send action and in the menu, and hands the picture to the view", async () => {
    const grid = await gridWith([frame(1, "Büro")]);
    expect(sendButton(grid)).toBeNull();
    await hover(grid);
    expect(sendButton(grid)!.textContent!.trim()).toBe("An Büro senden");
    expect(sendButton(grid)!.getAttribute("icon")).toBe("send");
    expect(sendButton(grid)!.getAttribute("variant")).toBe("on-image");
    expect(menu(grid)!.items[0]).toMatchObject({ id: "send", label: "An Büro senden" });
    const sent: string[][] = [];
    grid.addEventListener("lib-send", (e) => sent.push((e as CustomEvent<string[]>).detail));
    sendButton(grid)!.click();
    expect(sent).toEqual([["img-0"]]);
  });

  it("says the dialog follows when several frames take pictures; a frame that cannot does not count", async () => {
    const grid = await gridWith([frame(1, "Büro"), frame(2, "Flur")]);
    await hover(grid);
    expect(sendButton(grid)!.textContent!.trim()).toBe("Senden an …");
    expect(menu(grid)!.items[0]!.label).toBe("Senden an …");
    grid.frames = [frame(1, "Büro"), frame(2, "Alt", "unsupported")];
    await grid.updateComplete;
    expect(sendButton(grid)!.textContent!.trim()).toBe("An Büro senden");
  });

  it('never cuts the send words: the whole words, then "Senden" naming the frame in its tooltip (icon first to go), then the icon', async () => {
    const grid = await gridWith([frame(1, "Wohnzimmer über dem Kamin")]);
    await hover(grid);
    const full = sendButton(grid)! as HTMLElement & { updateComplete: Promise<unknown> };
    const mid = full.nextElementSibling as HTMLElement;
    const short = mid.nextElementSibling as HTMLElement;
    const midBtn = mid.querySelector("af-button") as HTMLElement & { updateComplete: Promise<unknown> };
    await Promise.all([full.updateComplete, midBtn.updateComplete]);
    await new Promise((r) => setTimeout(r, 0));
    const shown = (): string => (!full.classList.contains("cut") ? "full" : !mid.classList.contains("cut") ? "mid" : "icon");
    const width = (btn: HTMLElement, need: number, room: number): void => {
      const label = btn.shadowRoot!.querySelector<HTMLElement>(".label")!;
      Object.defineProperty(label, "scrollWidth", { configurable: true, value: need });
      Object.defineProperty(label, "clientWidth", { configurable: true, value: room });
    };
    // every relayout is a new tile width: the fit is measured once per width and words
    let tileWidth = 200;
    const row = full.parentElement!;
    const relayout = async (): Promise<void> => {
      tileWidth += 1;
      Object.defineProperty(row, "clientWidth", { configurable: true, value: tileWidth });
      grid.requestUpdate();
      await grid.updateComplete;
      await new Promise((r) => setTimeout(r, 0));
    };
    expect(shown()).toBe("full");
    // the middle step: short words, the frame named in its tooltip
    expect(mid.matches("af-tooltip.send-mid")).toBe(true);
    expect(mid.getAttribute("text")).toBe("An Wohnzimmer über dem Kamin senden");
    expect(midBtn.textContent!.trim()).toBe("Senden");
    expect((midBtn as unknown as { icon: string }).icon).toBe("send");
    expect(short.matches("af-icon-button.send-short[icon=send]")).toBe(true);
    expect(short.getAttribute("label")).toBe("An Wohnzimmer über dem Kamin senden");
    // whole words too wide, "Senden" fits: the short words show, never the icon
    width(full, 220, 120);
    width(midBtn, 50, 60);
    await relayout();
    expect(shown()).toBe("mid");
    expect((midBtn as unknown as { icon: string }).icon).toBe("send");
    // "Senden" with its icon too wide, without it fits: the words stay, the icon goes first
    const midLabel = midBtn.shadowRoot!.querySelector<HTMLElement>(".label")!;
    Object.defineProperty(midLabel, "scrollWidth", { configurable: true, get: () => ((midBtn as unknown as { icon: string }).icon ? 80 : 50) });
    Object.defineProperty(midLabel, "clientWidth", { configurable: true, get: () => ((midBtn as unknown as { icon: string }).icon ? 60 : 60) });
    await relayout();
    expect(shown()).toBe("mid");
    expect((midBtn as unknown as { icon: string }).icon).toBe("");
    // only a tile too small for "Senden" alone falls back to the icon
    width(midBtn, 50, 30);
    await relayout();
    expect(shown()).toBe("icon");
    // room again: back to the whole words
    width(full, 100, 120);
    await relayout();
    expect(shown()).toBe("full");
    expect((midBtn as unknown as { icon: string }).icon).toBe("send");
    // a render at the same width measures nothing: a focused "Senden" is never hidden for a moment, so it keeps focus
    width(full, 220, 120);
    width(midBtn, 50, 60);
    await relayout();
    expect(shown()).toBe("mid");
    width(full, 100, 120);
    grid.requestUpdate();
    await grid.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    expect(shown()).toBe("mid");
    // the CSS shows exactly the step fitSend picked
    const css = ([(customElements.get("lib-grid") as unknown as { styles: unknown }).styles].flat(Infinity) as { cssText?: string }[])
      .map((c) => c.cssText ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
    expect(css).toMatch(/\.actions \.send\.cut, \.actions \.send-mid, \.actions \.send-short \{ display: none; \}/);
    expect(css).toMatch(/\.actions \.send\.cut \+ \.send-mid \{ display: inline-flex; \}/);
    expect(css).toMatch(/\.actions \.send\.cut \+ \.send-mid\.cut \{ display: none; \}/);
    expect(css).toMatch(/\.actions \.send-mid\.cut \+ \.send-short \{ display: inline-flex; \}/);
    expect(css).toMatch(/\.actions \.send-mid af-button \{ --af-button-pad-x: calc\(var\(--af-space-1\) \+ var\(--af-space-0\)\); \}/);
    expect(menu(grid)!.items[0]!.label).toBe("An Wohnzimmer über dem Kamin senden");
    const sent: string[][] = [];
    grid.addEventListener("lib-send", (e) => sent.push((e as CustomEvent<string[]>).detail));
    midBtn.click();
    short.click();
    expect(sent).toEqual([["img-0"], ["img-0"]]);
  });

  it("shows the labelled send action on a hovered phone width tile too, but not on a touch screen", async () => {
    const grid = await gridWith([frame(1, "Büro")], [portrait(0)], { narrow: true });
    await hover(grid);
    expect(sendButton(grid)!.textContent!.trim()).toBe("An Büro senden");
  });

  it("offers no send action without a frame that takes pictures, the menu stays", async () => {
    const grid = await gridWith([frame(1, "Alt", "unsupported")]);
    await hover(grid);
    expect(sendButton(grid)).toBeNull();
    expect(menu(grid)!.items.map((i) => i.id)).not.toContain("send");
    expect(menu(grid)!.items[0]!.id).toBe("edit");
  });

  it("keeps the menu on a touch tile without hover, with the send action as its first item", async () => {
    touchScreen();
    const grid = await gridWith([frame(1, "Büro")], [portrait(0), portrait(1)]);
    for (const key of ["img-0", "img-1"]) {
      expect(menu(grid, key)!.items[0]).toMatchObject({ id: "send", label: "An Büro senden" });
      expect(sendButton(grid, key)).toBeNull();
    }
    const phone = await gridWith([frame(1, "Büro")], [portrait(2)], { narrow: true });
    expect(menu(phone, "img-2")!.items[0]!.label).toBe("An Büro senden");
    const five = await gridWith([frame(1, "Büro")], [portrait(3)], { narrow: true, cols: 5 });
    expect(cellOf(five, "img-3").querySelector(".actions")).toBeNull();
    // selecting hides the actions: the check owns the top start corner
    phone.selecting = true;
    await phone.updateComplete;
    expect(cellOf(phone, "img-2").querySelector(".actions")).toBeNull();
  });

  it("shows the same controls on keyboard focus, after the tile in tab order", async () => {
    const grid = await gridWith([frame(1, "Büro")]);
    tile(grid, "img-0").dispatchEvent(new Event("focus"));
    await grid.updateComplete;
    const send = sendButton(grid)!;
    expect(send.textContent!.trim()).toBe("An Büro senden");
    expect(tile(grid, "img-0").compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(send.compareDocumentPosition(menu(grid)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps editing and the trash open on a protected frame copy, a protected upload only gets the editor", async () => {
    const copy = portrait(0, { protected: true, source: "frame_import" });
    const grid = await gridWith([frame(1, "Büro")], [copy]);
    grid.canTrash = true;
    const ids = (grid as unknown as { menuItems(i: ImageEntry, s: string): { id: string }[] }).menuItems(copy, "").map((i) => i.id);
    expect(ids).toContain("edit");
    expect(ids).toContain("trash");
    const upload = portrait(1, { protected: true, source: "upload" });
    const idsOfUpload = (grid as unknown as { menuItems(i: ImageEntry, s: string): { id: string }[] }).menuItems(upload, "").map((i) => i.id);
    expect(idsOfUpload).toContain("edit");
    expect(idsOfUpload).not.toContain("trash");
  });

  it("shows the editor beside the menu on a protected frame copy, enabled, and hands it to the view", async () => {
    const copy = portrait(0, { protected: true, source: "frame_import" });
    const grid = await gridWith([frame(1, "Büro")], [copy]);
    grid.canTrash = true;
    await hover(grid);
    const edit = cellOf(grid, "img-0").querySelector<HTMLElement>(".actions af-icon-button.edit")!;
    expect(edit.getAttribute("label")).toBe("Bearbeiten");
    expect(edit.hasAttribute("disabled")).toBe(false);
    const picked: { id: string }[] = [];
    grid.addEventListener("lib-menu", (e) => picked.push((e as CustomEvent<{ id: string }>).detail));
    edit.click();
    expect(picked.map((p) => p.id)).toEqual(["edit"]);
    // a copy that is not protected has no extra button; its menu carries the editor as before
    const plain = await gridWith([frame(1, "Büro")], [portrait(0)]);
    await hover(plain);
    expect(cellOf(plain, "img-0").querySelector(".actions af-icon-button.edit")).toBeNull();
  });

  it("explains the lock in its tooltip, its label and the tile's name", async () => {
    const grid = await gridWith([frame(1, "Büro")], [portrait(0, { protected: true })]);
    const text = "Geschützt: eine Sicherung vom Rahmen. Bearbeiten und in den Papierkorb legen geht";
    const tip = cellOf(grid, "img-0").querySelector(".foot af-tooltip")!;
    expect(tip.getAttribute("text")).toBe(text);
    expect(tip.querySelector(".chip.lock")!.getAttribute("aria-label")).toBe(text);
    await (tile(grid, "img-0") as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(tile(grid, "img-0").getAttribute("aria-label")).toBe(`Bild 0, ${text}`);
  });

  it("gives every overlay one corner: the top row holds the actions, the foot the words and the lock", async () => {
    const wide = { ...frame(2, "Sofa"), info: { ...frame(2, "Sofa").info, mounting: 90 } } as Frame;
    const grid = await gridWith([frame(1, "Büro"), wide], [portrait(0, { protected: true, width: 4000, height: 1000 })]);
    grid.chips = new Map([["img-0", { text: "Sofa", hint: "Gerade auf Sofa" }]]);
    await hover(grid);
    const pic = cellOf(grid, "img-0").querySelector(".pic")!;
    // the overlays are the children of the picture band next to the tile: two rows, nothing loose
    expect([...pic.children].map((c) => (c.localName === "af-thumb" ? "tile" : c.className.trim()))).toEqual(["tile", "foot", "actions"]);
    expect([...pic.querySelectorAll(".actions > *")].map((c) => (c.classList.contains("end") ? "end" : "start"))).toEqual(["start", "start", "start", "start", "end"]);
    expect([...pic.querySelectorAll(".foot > *")].map((c) => c.localName)).toEqual(["span", "af-tooltip"]);
    const css = ([(customElements.get("lib-grid") as unknown as { styles: unknown }).styles].flat(Infinity) as { cssText?: string }[])
      .map((c) => c.cssText ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
    const rule = (sel: string): string => css.match(new RegExp(`(?:^|[}/]) ?${sel.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`))?.[1] ?? "";
    expect(rule(".actions")).toMatch(/top: var\(--af-space-2\)/);
    expect(rule(".actions")).not.toMatch(/bottom:/);
    expect(rule(".foot")).toMatch(/bottom: var\(--af-space-2\)/);
    expect(rule(".foot")).not.toMatch(/top:/);
    // both rows sit on the picture, not in the flow under it
    expect(rule(".foot")).toMatch(/^ position: absolute;/);
    expect(rule(".actions")).toMatch(/^ position: absolute;/);
    // hidden controls show for the pointer and for the keyboard alike
    expect(css).toMatch(/\.cell:hover \.actions, \.cell:focus-within \.actions \{ opacity: 1; \}/);
    // a chip places itself in no corner: only the two rows do
    expect(rule(".chip")).not.toMatch(/position: absolute/);
    expect(css).not.toMatch(/\.chip[.\w]* \{[^}]*(top|bottom|left|right):/);
  });

  it("draws no fit strip: no orientation glyph and no percent on a hovered or focused tile", async () => {
    const wide = { ...frame(2, "Sofa"), info: { ...frame(2, "Sofa").info, mounting: 90 } } as Frame;
    const grid = await gridWith([frame(1, "Büro"), wide], [portrait(0), portrait(1, { width: 1600, height: 1200 })]);
    await hover(grid, "img-0");
    tile(grid, "img-1").dispatchEvent(new Event("focus"));
    await grid.updateComplete;
    for (const key of ["img-0", "img-1"]) {
      const cell = cellOf(grid, key);
      expect(cell.querySelector('af-icon[name="portrait"], af-icon[name="landscape"], .fit, .fitwin, .strip')).toBeNull();
      expect(cell.querySelector(".pic")!.textContent).not.toMatch(/%/);
    }
  });
});
