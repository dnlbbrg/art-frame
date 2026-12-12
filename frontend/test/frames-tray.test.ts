// @vitest-environment happy-dom
/**
 * The library tray beside the frame list. It is its own element: a card column that stays in view, more than six pictures in the frames' shape, a
 * register with counts, one useful line per picture, the picture on a frame marked, Enter sends, a press drags.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FrameEntry, ImageEntry } from "../src/api/contract";
import type { FixtureName } from "../src/data/fixtures";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage, t } from "../src/i18n";
import { AfFramesTray, framesShowing, trayLine, trayRatio, type TraySend } from "../src/views/frames/frames-tray";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frames-view";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

const css = (): string =>
  [AfFramesTray.styles]
    .flat(3)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n");

async function tray(fixture: FixtureName | string, layout: "side" | "strip" = "side"): Promise<{ el: AfFramesTray; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: fixture as FixtureName }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const el = document.createElement("af-frames-tray") as AfFramesTray;
  el.setAttribute("layout", layout);
  el.setAttribute("base-path", "/af");
  host.append(el);
  for (let i = 0; i < 8; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return { el, store };
}

const root = (el: AfFramesTray): ShadowRoot => el.shadowRoot!;
const tiles = (el: AfFramesTray): HTMLElement[] => [...root(el).querySelectorAll<HTMLElement>("af-thumb.tile")];
const lines = (el: AfFramesTray): string[] => [...root(el).querySelectorAll(".line")].map((n) => n.textContent?.trim() ?? "");

afterEach(() => {
  document.body.innerHTML = "";
  setLanguage("de");
});

describe("tray captions: never a wall of 'Bild ohne Titel'", () => {
  const image = (over: Partial<ImageEntry>): ImageEntry => ({ id: "i1", title: "", albums: [], created_at: new Date(2026, 11, 12, 9).toISOString(), ...over }) as ImageEntry;
  const now = new Date(2026, 11, 12, 18).getTime();

  it("a title stands as it is, an untitled picture says its album, its frame of origin or the day it came", () => {
    setLanguage("de");
    expect(trayLine(image({ title: "  Dünen bei Sylt " }), [], () => null, now)).toEqual({ text: "Dünen bei Sylt", titled: true });
    const albums = [{ id: "a1", name: "Reisen", image_ids: ["i1"] }] as never;
    expect(trayLine(image({ albums: ["a1"] }), albums, () => null, now)).toEqual({ text: "Album Reisen", titled: false });
    expect(trayLine(image({ origins: [{ device_id: "d1" }] } as never), [], (id) => (id === "d1" ? "Flur" : null), now).text).toBe("Von Flur");
    expect(trayLine(image({}), [], () => null, now).text).toBe("Heute hinzugefügt");
    const yesterday = new Date(2026, 11, 11, 9).toISOString();
    expect(trayLine(image({ created_at: yesterday }), [], () => null, now).text).toBe("Gestern hinzugefügt");
  });

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: no tile of the rendered tray reads the untitled word, titles keep one line`, async () => {
      setLanguage(lang);
      const { el, store } = await tray("default");
      const untitledInLibrary = (store.library(el.libraryQuery)?.images ?? []).filter((i) => !i.title?.trim()).length;
      expect(untitledInLibrary, "the fixture must hold untitled pictures for this to bind").toBeGreaterThan(0);
      expect(lines(el).length).toBe(tiles(el).length);
      expect(lines(el)).not.toContain(t("common.untitled"));
      expect(lines(el).every((l) => l.length > 0)).toBe(true);
      expect(css()).toMatch(/\.line\s*\{[^}]*white-space:\s*nowrap[^}]*\}/);
      expect(css()).toMatch(/\.line\s*\{[^}]*text-overflow:\s*ellipsis/);
    });
  }
});

describe("the untitled word nowhere in the tray's flow: tile label, armbar, toast", () => {
  for (const lang of ["de", "en"] as const) {
    it(`${lang}: an untitled tile is named by its line, a titled one by its title`, async () => {
      setLanguage(lang);
      const { el } = await tray("default");
      const all = tiles(el);
      const labels = all.map((tile) => tile.getAttribute("label") ?? "");
      expect(labels.length).toBeGreaterThan(0);
      expect(labels.filter((l) => l.includes(t("common.untitled")))).toEqual([]);
      const untitled = all.find((tile) => !tile.querySelector(".line")!.classList.contains("titled"))!;
      expect(untitled, "the fixture must hold an untitled picture").toBeTruthy();
      const line = untitled.querySelector(".line")!.textContent!.trim();
      expect(untitled.getAttribute("label")).toContain(t("frames.tray.picture", { line }));
      const titled = all.find((tile) => tile.querySelector(".line")!.classList.contains("titled"))!;
      expect(titled.getAttribute("label")).toContain(titled.querySelector(".line")!.textContent!.trim());
    });
  }

  async function framesPage(): Promise<{ view: AfViewFrames; store: Store }> {
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    document.body.append(host);
    const view = document.createElement("af-view-frames") as AfViewFrames;
    Object.assign(view, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    host.append(view);
    await view.updateComplete;
    (view as unknown as { measure(w: number): void }).measure(1440);
    await view.updateComplete;
    return { view, store };
  }
  const picture = (title: string | null): ImageEntry => ({ id: "lab-1", title, albums: [], thumb_url: "", created_at: new Date().toISOString() }) as unknown as ImageEntry;

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: arming an untitled picture asks for "this picture", a titled one names it`, async () => {
      setLanguage(lang);
      const { view } = await framesPage();
      const trayEl = view.shadowRoot!.querySelector("af-frames-tray")!;
      trayEl.dispatchEvent(new CustomEvent("tray-arm", { detail: picture(null), bubbles: true, composed: true }));
      await view.updateComplete;
      const armbar = (): string => view.shadowRoot!.querySelector(".armbar span")?.textContent?.trim() ?? "";
      expect(armbar()).toBe(t("frames.arm.promptPicture"));
      expect(armbar()).not.toContain(t("common.untitled"));
      trayEl.dispatchEvent(new CustomEvent("tray-arm", { detail: picture("  Dünen "), bubbles: true, composed: true }));
      await view.updateComplete;
      expect(armbar()).toBe(t("frames.arm.prompt", { title: "Dünen" }));
    });

    it(`${lang}: sending an untitled picture raises no toast (the dock carries delivery)`, async () => {
      setLanguage(lang);
      const { view, store } = await framesPage();
      const toast = vi.spyOn(store, "toast");
      const send = vi.spyOn(store.actions, "send").mockResolvedValue(undefined as never);
      const deviceId = store.state.frames[0]!.info.device_id;
      const trayEl = view.shadowRoot!.querySelector("af-frames-tray")!;
      trayEl.dispatchEvent(new CustomEvent("tray-send", { detail: { image: picture(""), deviceId }, bubbles: true, composed: true }));
      await vi.waitFor(() => expect(send).toHaveBeenCalled());
      expect(toast).not.toHaveBeenCalled();
    });
  }
});

describe("tray: more than six pictures, a count, the frames' shape", () => {
  it("the side column shows the library page, not six pictures, and the register counts it", async () => {
    const { el, store } = await tray("trayMany");
    const cache = store.library(el.libraryQuery)!;
    expect(tiles(el).length).toBeGreaterThan(6);
    expect(tiles(el).length).toBe(cache.images.length);
    const register = root(el).querySelector<HTMLElement & { options: { id: string; count?: number }[]; value: string }>("af-filter-register")!;
    expect(register.value).toBe("recent");
    expect(register.options[0]).toMatchObject({ id: "recent", count: cache.total });
    expect(register.options.length).toBe(1 + store.state.albums.length);
    // not all 200 come at once: the sentinel pages in the rest
    expect(root(el).querySelector(".sentinel")).toBeTruthy();
  });

  it("tiles take the frames' aspect: upright 3:4, lying 4:3, mixed square", () => {
    const f = (orientation: "portrait" | "landscape"): FrameEntry => ({ info: { device_id: orientation, orientation, mounting: 0 } }) as unknown as FrameEntry;
    expect(trayRatio([f("portrait"), f("portrait")]).css).toBe("3 / 4");
    expect(trayRatio([f("landscape")]).css).toBe("4 / 3");
    expect(trayRatio([f("portrait"), f("landscape")]).css).toBe("1 / 1");
    expect(trayRatio([]).css).toBe("1 / 1");
  });
});

describe("tray: the picture on a frame is marked", () => {
  it("exactly the pictures a frame shows wear the mark, with that frame's name", async () => {
    const { el, store } = await tray("default");
    const shown = new Set(store.state.frames.map((f) => f.current_image_id).filter(Boolean));
    const cells = [...root(el).querySelectorAll<HTMLElement>(".cell[data-id]")];
    const marked = cells.filter((c) => c.querySelector(".on .mark")).map((c) => c.dataset.id);
    const expected = cells.map((c) => c.dataset.id).filter((id) => shown.has(id!));
    expect(expected.length, "the fixture must show some library pictures on frames").toBeGreaterThan(0);
    expect(marked).toEqual(expected);
    const first = cells.find((c) => c.dataset.id === expected[0])!;
    const frame = store.state.frames.find((f) => f.current_image_id === expected[0])!;
    expect(first.querySelector(".mark")?.textContent).toContain(store.frameName(frame.info.device_id));
    expect(framesShowing({ id: expected[0] } as ImageEntry, store.state.frames).length).toBeGreaterThan(0);
  });
});

describe("tray: a card column that stays in view", () => {
  it("beside the board it sticks and its pictures scroll inside the panel", async () => {
    const { el } = await tray("default", "side");
    expect(css()).toMatch(/:host\(\[layout="?side"?\]\)\s*\{[^}]*position:\s*sticky/);
    expect(css()).toMatch(/\.body\s*\{[^}]*overflow-y:\s*auto/);
    const panel = root(el).querySelector(".panel")!;
    expect(panel.querySelector(".head h2")).toBeTruthy();
    expect(panel.querySelector(".body .grid")).toBeTruthy();
    // one card surface: the raised ground and the border, no shadow
    const block = css().match(/\n\s*\.panel\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(block).toMatch(/background:\s*var\(--af-surface-raised\)/);
    expect(block).toMatch(/border:\s*var\(--af-border\)/);
    expect(block).not.toMatch(/box-shadow/);
  });

  it("measure() bounds the panel to the visible page: at rest, stuck, and at the board's end", async () => {
    const { el } = await tray("default", "side");
    const rect = (top: number, bottom: number): DOMRect => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    const page = document.createElement("div");
    document.body.append(page);
    vi.spyOn(page, "getBoundingClientRect").mockReturnValue(rect(0, 900));
    (el as unknown as { scroller: HTMLElement }).scroller = page;
    el.style.top = "24px";
    let trayTop = 263;
    let boardBottom = 4000;
    vi.spyOn(el, "getBoundingClientRect").mockImplementation(() => rect(trayTop, trayTop + 10));
    vi.spyOn(el.parentElement!, "getBoundingClientRect").mockImplementation(() => rect(0, boardBottom));
    const measure = (): string => {
      (el as unknown as { measure(): void }).measure();
      return el.style.getPropertyValue("--_avail");
    };
    // at rest under the title: from its top to the fold less the sticky gap
    expect(measure()).toBe(`${900 - 24 - 263}px`);
    // stuck (its box has scrolled above the sticky line): from the sticky line, the whole page height
    trayTop = -200;
    expect(measure()).toBe(`${900 - 24 - 24}px`);
    // at the page's end the board ends above the fold: the panel ends with the board
    boardBottom = 600;
    expect(measure()).toBe(`${600 - 24}px`);
    // the strip is not bounded
    el.style.removeProperty("--_avail");
    el.layout = "strip";
    expect(measure()).toBe("");
  });

  it("under the board it is one row that scrolls sideways", () => {
    expect(css()).toMatch(/:host\(\[layout="?strip"?\]\) \.grid\s*\{[^}]*grid-auto-flow:\s*column/);
  });
});

describe("tray: the empty library", () => {
  for (const lang of ["de", "en"] as const) {
    it(`${lang}: one sentence and the upload, no hint, no link, no register`, async () => {
      setLanguage(lang);
      const { el } = await tray("nopictures");
      const empty = root(el).querySelector<HTMLElement & { headline: string; tier: string }>("af-empty")!;
      expect(empty.tier).toBe("section");
      expect(empty.headline).toBe(t("frames.tray.emptyText"));
      expect(root(el).querySelector(".hint")).toBeNull();
      expect(root(el).querySelector(".more")).toBeNull();
      expect(root(el).querySelector("af-filter-register")).toBeNull();
      expect(root(el).querySelector(".state af-button.upload")?.getAttribute("icon")).toBe("upload");
    });
  }
});

describe("tray: keyboard and pointer", () => {
  const key = (tile: HTMLElement): KeyboardEvent => {
    const e = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true, cancelable: true });
    tile.dispatchEvent(e);
    return e;
  };

  it("one frame that takes pictures: Enter sends to it at once", async () => {
    const { el, store } = await tray("trayOneFrame");
    const sent = vi.fn();
    el.addEventListener("tray-send", (e) => sent((e as CustomEvent<TraySend>).detail));
    const tile = tiles(el)[0]!;
    expect(key(tile).defaultPrevented).toBe(true);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0]![0].deviceId).toBe(store.state.frames[0]!.info.device_id);
    expect(root(el).querySelector("lib-send")).toBeNull();
  });

  it("several frames: Enter opens the 'Senden an' dialog and sends nothing yet", async () => {
    const { el } = await tray("default");
    const sent = vi.fn();
    el.addEventListener("tray-send", sent);
    key(tiles(el)[0]!);
    await vi.waitFor(() => expect(root(el).querySelector("lib-send")).toBeTruthy());
    expect(sent).not.toHaveBeenCalled();
  });

  it("a click arms the picture, a second click disarms it", async () => {
    const { el } = await tray("default");
    const armed: unknown[] = [];
    el.addEventListener("tray-arm", (e) => armed.push((e as CustomEvent).detail));
    tiles(el)[0]!.click();
    expect((armed[0] as ImageEntry)?.id).toBe(root(el).querySelector<HTMLElement>(".cell")!.dataset.id);
    el.armedId = (armed[0] as ImageEntry).id;
    await el.updateComplete;
    tiles(el)[0]!.click();
    expect(armed[1]).toBeNull();
  });

  it("a mouse press and a move lift the picture through the shared drag engine", async () => {
    const { el } = await tray("default");
    const over: string[] = [];
    el.addEventListener("tray-over", (e) => over.push((e as CustomEvent<string>).detail));
    el.dropAt = () => ({ id: "dev-x", accepts: true, shape: null });
    const tile = tiles(el)[0]!;
    tile.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerId: 7, pointerType: "mouse", clientX: 10, clientY: 10, bubbles: true }));
    expect(el.drag).toBeDefined();
    window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 7, pointerType: "mouse", clientX: 60, clientY: 60, cancelable: true }));
    expect(tile.hasAttribute("dragging")).toBe(true);
    // the lifted picture grows in the next frame, then follows the pointer onto the frame row under it
    await new Promise((ok) => setTimeout(ok, 20));
    window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 7, pointerType: "mouse", clientX: 80, clientY: 80, cancelable: true }));
    expect(over).toContain("dev-x");
    // Escape flies it back; once it has landed the tile is itself again
    el.drag!.cancel();
    await vi.waitFor(() => expect(el.drag).toBeUndefined(), { timeout: 2000 });
    expect(tile.hasAttribute("dragging")).toBe(false);
    expect(over.at(-1)).toBe("");
  });

  it("an exhausted request budget blocks the drag as it blocks Enter", async () => {
    const { el, store } = await tray("default");
    vi.spyOn(store, "budgetExhausted").mockReturnValue(true);
    const tile = tiles(el)[0]!;
    tile.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerId: 8, pointerType: "mouse", clientX: 10, clientY: 10, bubbles: true }));
    expect(el.drag).toBeUndefined();
  });
});
