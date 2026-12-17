// @vitest-environment happy-dom
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry } from "../../src/api/contract";
import { SIZE } from "../../src/styles/sizes";
import { justifyRows } from "../../src/views/library/logic";
import type { GridItem, LibGrid } from "../../src/views/library/lib-grid";
import type { LibImport } from "../../src/views/library/lib-import";
import type { BrowseNode } from "../../src/views/library/media-browse";
import type { UploadJob } from "../../src/views/library/uploads";

let GridClass: { styles: unknown };
let ImportClass: { styles: unknown };

beforeAll(async () => {
  // happy-dom has no layout: a no-op observer keeps the grid on its fallback width.
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  GridClass = (await import("../../src/views/library/lib-grid")).LibGrid as unknown as { styles: unknown };
  ImportClass = (await import("../../src/views/library/lib-import")).LibImport as unknown as { styles: unknown };
});

afterEach(() => document.body.replaceChildren());

const cssOf = (styles: unknown): string =>
  ([styles].flat(Infinity) as { cssText?: string }[])
    .map((s) => s.cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

/** Every declaration block whose selector list contains `selector` exactly. */
function blocks(css: string, selector: string): string[] {
  const out: string[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1]!.split(",").map((s) => s.trim());
    if (sels.includes(selector)) out.push(m[2]!);
  }
  return out;
}
const decl = (css: string, selector: string): string => blocks(css, selector).join(";");

const LONG_DE = "Morgenlicht über der Elbe bei Blankenese mit Nebelbänken und Fährschiffen";
const LONG_EN = "Morning light over the river with drifting fog banks and the first ferries";

const image = (n: number, title: string): ImageEntry =>
  ({ id: `img-${n}`, title, albums: [], focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", trashed_at: null, thumb_url: "", width: 1200, height: 1600 }) as unknown as ImageEntry;

async function mountGrid(items: GridItem[], selected: string[] = []): Promise<LibGrid> {
  const grid = document.createElement("lib-grid") as LibGrid;
  grid.items = items;
  grid.selected = new Set(selected);
  document.body.append(grid);
  await grid.updateComplete;
  return grid;
}
const cell = (grid: LibGrid, key: string): HTMLElement => grid.shadowRoot!.querySelector<HTMLElement>(`.cell[data-key="${key}"]`)!;

describe("selection ring, check and focus come from af-thumb; the grid adds only the neutral pulse and marquee", () => {
  it("library grid and import sheet draw their tiles with af-thumb, not their own ring, check or focus", () => {
    const grid = cssOf(GridClass.styles);
    const imp = cssOf(ImportClass.styles);
    for (const css of [grid, imp]) {
      expect(css).not.toMatch(/\.tile::after|\.check \{|\.tile:focus-visible|\.thumb:focus-visible|--af-selected-wash/);
      expect(css).not.toMatch(/--af-accent/);
    }
    expect(imp).toMatch(/af-thumb \{/);
  });

  it("no red ink next to a picture: the marquee and the arrival pulse use the neutral selection tokens", () => {
    const grid = cssOf(GridClass.styles);
    expect(decl(grid, ".marquee")).toMatch(/border: var\(--af-line-w\) solid var\(--af-picture-select\)/);
    expect(decl(grid, ".marquee")).not.toMatch(/--af-accent|--af-focus/);
    expect(decl(grid, ".cell.pulse .pic::after")).toMatch(/border: var\(--af-border-select\)/);
  });

  it("library grid: the arrival pulse fades opacity and returns to the tile's state", () => {
    const css = cssOf(GridClass.styles);
    const pulse = decl(css, ".cell.pulse .pic::after");
    expect(pulse).toMatch(/animation: ring /);
    expect(css).toMatch(/@keyframes ring \{ 0%, 70% \{ opacity: 1; \} 100% \{ opacity: 0; \} \}/);
  });

  it("library grid: nothing grey or red sits behind a selected picture", async () => {
    const grid = await mountGrid([{ kind: "image", key: "img-0", image: image(0, "Bild") }], ["img-0"]);
    const css = cssOf(GridClass.styles);
    for (const sel of [".cell", ".cell.selected", ".pic", ".cell.selected .pic", ".tile"]) expect(decl(css, sel), sel).not.toMatch(/background/);
    expect(cell(grid, "img-0").querySelector("af-thumb")!.hasAttribute("selected")).toBe(true);
    expect(cell(grid, "img-0").querySelector("af-thumb")!.hasAttribute("selectable")).toBe(true);
  });

  it("library grid: selected and unselected tiles carry their state class, a pulse only on the highlight", async () => {
    const grid = await mountGrid(
      [0, 1, 2].map((n) => ({ kind: "image", key: `img-${n}`, image: image(n, `Bild ${n}`) })),
      ["img-1"],
    );
    expect(cell(grid, "img-0").classList.contains("selected")).toBe(false);
    expect(cell(grid, "img-1").classList.contains("selected")).toBe(true);
    grid.selected = new Set(["img-0"]);
    grid.highlight = "img-2";
    await grid.updateComplete;
    expect(cell(grid, "img-0").classList.contains("selected")).toBe(true);
    expect(cell(grid, "img-1").classList.contains("selected")).toBe(false);
    expect(cell(grid, "img-2").classList.contains("pulse")).toBe(true);
    expect(cell(grid, "img-0").classList.contains("pulse")).toBe(false);
  });
});

describe("picture captions wrap to two lines in every library grid", () => {
  it("wide grids reserve two caption lines, narrow grids none", () => {
    expect(SIZE.tileCaption).toBe(8 + 2 * 22);
    for (const w of [600, 1000, 1600]) {
      const l = justifyRows([0.75, 1.5, 1], { width: w, narrow: false });
      expect(l.captionH).toBe(SIZE.tileCaption);
      expect(l.rows[1] ? l.rows[1].top - l.rows[0]!.top : l.total).toBeGreaterThan(SIZE.tileCaption);
    }
    expect(justifyRows([0.75], { width: 390, narrow: true }).captionH).toBe(0);
    expect(justifyRows([0.75], { width: 390, narrow: true, pinch: true }).captionH).toBe(0);
  });

  for (const [name, get, sel] of [
    ["library grid", () => cssOf(GridClass.styles), ".caption .name"],
    ["import sheet", () => cssOf(ImportClass.styles), ".cap"],
  ] as const) {
    it(`${name}: picture type, two lines high, hyphenated, no CSS clamp that cuts inside a word`, () => {
      const d = decl(get(), sel);
      expect(d).toMatch(/font: var\(--af-type-picture\)/);
      expect(d).toMatch(/(^|; ?)(max-)?height: 2lh/);
      expect(d).toMatch(/overflow: hidden/);
      expect(d).toMatch(/hyphens: auto; ?hyphenate-limit-chars: 14 4 4/); // Safari broke "Re-staurant"
      expect(d).toMatch(/overflow-wrap: normal/);
      // a line clamp puts its ellipsis wherever the second line runs out of room ("über de…")
      expect(d).not.toMatch(/line-clamp|nowrap|text-overflow|overflow-wrap: anywhere|word-break/);
    });
  }

  for (const title of [LONG_DE, LONG_EN]) {
    it(`library grid (all, album and imports): the full title is in the caption: ${title.slice(0, 20)}`, async () => {
      const job = { id: "job-1", kind: "import", state: "processing", progress: 0.5, title, preview: "", image: null, problem: null } as unknown as UploadJob;
      const grid = await mountGrid([
        { kind: "image", key: "img-0", image: image(0, title) },
        { kind: "job", key: "job-1", job },
      ]);
      expect(cell(grid, "img-0").querySelector(".caption .name")!.textContent).toBe(title);
      expect(cell(grid, "job-1").querySelector(".caption .name")!.textContent).toBe(title);
    });
  }

  it("library grid: an untitled picture keeps its muted caption", async () => {
    const grid = await mountGrid([{ kind: "image", key: "img-0", image: image(0, "") }]);
    expect(cell(grid, "img-0").querySelector(".caption .name")!.classList.contains("untitled")).toBe(true);
  });
});

describe("import sheet thumbnails", () => {
  const node = (title: string, n: number): BrowseNode => ({ title, media_content_id: `media-source://local/${n}`, media_class: "image", can_expand: false, can_play: true, thumbnail: null });

  async function mountImport(titles: string[]): Promise<LibImport> {
    const sheet = document.createElement("lib-import") as LibImport;
    sheet.browse = async () => ({ title: "root", media_content_id: "root", media_class: "directory", can_expand: true, can_play: false, children: titles.map(node) });
    document.body.append(sheet);
    sheet.open = true;
    await sheet.updateComplete;
    for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0));
    await sheet.updateComplete;
    return sheet;
  }
  const thumbs = (s: LibImport): HTMLElement[] => [...s.shadowRoot!.querySelectorAll<HTMLElement>("af-thumb")];

  it("captions each picture with its full title on up to two lines, without the file extension", async () => {
    const sheet = await mountImport([`${LONG_DE}.jpg`, `${LONG_EN}.jpeg`, "IMG_2041.HEIC"]);
    const caps = thumbs(sheet).map((b) => b.querySelector(".cap")!.textContent);
    expect(caps).toEqual([LONG_DE, LONG_EN, "IMG_2041"]);
    // the checkbox keeps the full media name as its accessible name; the caption is not read twice
    await (thumbs(sheet)[0] as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(thumbs(sheet)[0]!.getAttribute("aria-label")).toBe(`${LONG_DE}.jpg`);
    expect(thumbs(sheet)[0]!.querySelector(".cap")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("toggles unselected and selected, and imports the caption as the picture title", async () => {
    const sheet = await mountImport([`${LONG_DE}.jpg`, "Hafen.png"]);
    const [a, b] = thumbs(sheet);
    const settle = async (): Promise<void> => {
      await sheet.updateComplete;
      await Promise.all(thumbs(sheet).map((x) => (x as unknown as { updateComplete: Promise<unknown> }).updateComplete));
    };
    await settle();
    expect(a!.getAttribute("aria-checked")).toBe("false");
    a!.click();
    await settle();
    expect(a!.getAttribute("aria-checked")).toBe("true");
    expect(b!.getAttribute("aria-checked")).toBe("false");
    b!.click();
    a!.click();
    await settle();
    expect(a!.getAttribute("aria-checked")).toBe("false");
    expect(b!.getAttribute("aria-checked")).toBe("true");
    a!.click();
    await settle();
    const picked: { items: { title: string }[] }[] = [];
    sheet.addEventListener("lib-import", (e) => picked.push((e as CustomEvent<{ items: { title: string }[] }>).detail));
    sheet.shadowRoot!.querySelector<HTMLElement>("af-button.confirm")!.click();
    expect(picked.at(-1)!.items.map((i) => i.title)).toEqual(["Hafen", LONG_DE]);
  });
});

describe("import sheet picks follow the tile's own toggle", () => {
  it("a tile that toggled itself is picked, whatever the order of click listeners", async () => {
    const sheet = document.createElement("lib-import") as LibImport;
    sheet.browse = async () => ({
      title: "root",
      media_content_id: "root",
      media_class: "directory",
      can_expand: true,
      can_play: false,
      children: [{ title: "Hafen.png", media_content_id: "media-source://local/1", media_class: "image", can_expand: false, can_play: true, thumbnail: null }],
    });
    document.body.append(sheet);
    sheet.open = true;
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
    const tile = sheet.shadowRoot!.querySelector<HTMLElement & { selected: boolean }>("af-thumb")!;
    tile.dispatchEvent(new CustomEvent("af-toggle", { bubbles: true, composed: true, detail: { selected: true } }));
    await sheet.updateComplete;
    expect(tile.selected).toBe(true);
    const picked: { items: { title: string }[] }[] = [];
    sheet.addEventListener("lib-import", (e) => picked.push((e as CustomEvent<{ items: { title: string }[] }>).detail));
    sheet.shadowRoot!.querySelector<HTMLElement>("af-button.confirm")!.click();
    expect(picked.at(-1)!.items.map((i) => i.title)).toEqual(["Hafen"]);
  });
});

describe("import sheet shift range", () => {
  const kids = [1, 2, 3, 4].map((n) => ({ title: `P${n}.png`, media_content_id: `media-source://local/${n}`, media_class: "image", can_expand: false, can_play: true, thumbnail: null }));
  const setup = async (): Promise<{ sheet: LibImport; tiles: HTMLElement[] }> => {
    const sheet = document.createElement("lib-import") as LibImport;
    sheet.browse = async () => ({ title: "root", media_content_id: "root", media_class: "directory", can_expand: true, can_play: false, children: kids });
    document.body.append(sheet);
    sheet.open = true;
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
    return { sheet, tiles: [...sheet.shadowRoot!.querySelectorAll<HTMLElement>("af-thumb")] };
  };
  const confirmed = (sheet: LibImport): string[] => {
    const got: string[] = [];
    sheet.addEventListener("lib-import", (e) => got.push(...(e as CustomEvent<{ items: { title: string }[] }>).detail.items.map((i) => i.title)));
    sheet.shadowRoot!.querySelector<HTMLElement>("af-button.confirm")!.click();
    return got;
  };

  it("a shift pointerdown plus click picks the range from the anchor", async () => {
    const { sheet, tiles } = await setup();
    tiles[0]!.click();
    tiles[2]!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, composed: true, shiftKey: true }));
    tiles[2]!.click();
    await sheet.updateComplete;
    expect(confirmed(sheet)).toEqual(["P1", "P2", "P3"]);
  });

  it("Shift+Enter on a focused tile picks the range too", async () => {
    const { sheet, tiles } = await setup();
    tiles[0]!.click();
    tiles[3]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, composed: true, cancelable: true }));
    await sheet.updateComplete;
    expect(confirmed(sheet)).toEqual(["P1", "P2", "P3", "P4"]);
  });

  it("a plain click after a range picks one tile", async () => {
    const { sheet, tiles } = await setup();
    tiles[0]!.click();
    tiles[3]!.click();
    await sheet.updateComplete;
    expect(confirmed(sheet)).toEqual(["P1", "P4"]);
  });
});

describe("long titles end on a whole word plus an ellipsis, never cut inside one", () => {
  // happy-dom has no layout: a caption box of CHARS characters per line, 22 px lines, two lines high, words wrap whole
  const LINE = 22;
  let CHARS = 20;
  const lines = (text: string): number => {
    let n = 0;
    let used = 0;
    for (const w of text.split(/\s+/).filter(Boolean)) {
      if (used && used + 1 + w.length <= CHARS) used += 1 + w.length;
      else {
        n += Math.ceil(w.length / CHARS);
        used = w.length % CHARS || CHARS;
      }
    }
    return n;
  };
  const proto = HTMLElement.prototype;
  const saved = (["scrollHeight", "clientHeight", "clientWidth", "scrollWidth"] as const).map((k) => [k, Object.getOwnPropertyDescriptor(Element.prototype, k)] as const);
  beforeAll(() => {
    const box = (el: HTMLElement): boolean => el.dataset.title !== undefined;
    Object.defineProperty(proto, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return box(this) ? lines(this.textContent ?? "") * LINE : 0;
      },
    });
    Object.defineProperty(proto, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return box(this) ? Math.min(2, lines(this.textContent ?? "")) * LINE : 0;
      },
    });
    Object.defineProperty(proto, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return box(this) ? CHARS * 8 : 0;
      },
    });
    // a word wider than the line does not wrap (overflow-wrap: normal), it sticks out sideways
    Object.defineProperty(proto, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return box(this) ? Math.max(0, ...(this.textContent ?? "").split(/\s+/).map((w) => w.length)) * 8 : 0;
      },
    });
  });
  afterAll(() => {
    for (const [k] of saved) delete (proto as unknown as Record<string, unknown>)[k];
  });
  afterEach(() => {
    CHARS = 20;
  });

  const ROOF = "Dachterrasse mit Blick über die Altstadt im Abendlicht";

  async function fitted(title: string): Promise<string> {
    const { fitTitle } = await import("../../src/views/library/fit-title");
    const el = document.createElement("span");
    el.dataset.title = title;
    fitTitle(el, title);
    return el.textContent ?? "";
  }

  /** The shortened text is leading whole words plus one ellipsis, fits two lines, and one more word would not. */
  function expectWholeWords(text: string, full: string): void {
    expect(text.endsWith("…")).toBe(true);
    const kept = text.slice(0, -1).split(" ");
    const words = full.split(" ");
    expect(kept).toEqual(words.slice(0, kept.length));
    expect(lines(text)).toBeLessThanOrEqual(2);
    expect(lines(`${words.slice(0, kept.length + 1).join(" ")}…`)).toBeGreaterThan(2);
  }

  /** A word wider than the line: a leading part of it plus one ellipsis, within the width, never the ellipsis alone. */
  function expectCutWord(text: string, word: string, chars: number): void {
    expect(text.endsWith("…")).toBe(true);
    const part = text.slice(0, -1);
    expect(part.length).toBeGreaterThan(0);
    expect(word.startsWith(part)).toBe(true);
    expect(text.length).toBeLessThanOrEqual(chars);
  }

  it("a title that fits two lines stays whole, without an ellipsis", async () => {
    expect(await fitted("Hafen")).toBe("Hafen");
    expect(await fitted("Stillleben mit Birnen")).toBe("Stillleben mit Birnen");
    expect(await fitted("")).toBe("");
  });

  it("the import sheet title of the 390 px shot ends after a whole word", async () => {
    expect(await fitted(ROOF)).toBe("Dachterrasse mit Blick über die…");
  });

  for (const chars of [8, 12, 16, 20, 28]) {
    for (const title of [ROOF, LONG_DE, LONG_EN]) {
      it(`${chars} characters a line: ${title.slice(0, 16)}`, async () => {
        CHARS = chars;
        const text = await fitted(title);
        if (lines(title) <= 2) expect(text).toBe(title);
        else if (title.split(" ")[0]!.length > chars) expectCutWord(text, title.split(" ")[0]!, chars);
        else expectWholeWords(text, title);
      });
    }
  }

  it("a single word too long for the line is cut to the most letters that fit plus an ellipsis", async () => {
    CHARS = 8;
    expect(await fitted("Donaudampfschifffahrtsgesellschaft am Morgen")).toBe("Donauda…");
    expect(await fitted("Donaudampfschifffahrtsgesellschaft")).toBe("Donauda…");
    for (const chars of [6, 8, 12, 20]) {
      CHARS = chars;
      expectCutWord(await fitted("Donaudampfschifffahrtsgesellschaft"), "Donaudampfschifffahrtsgesellschaft", chars);
      expectCutWord(await fitted("Donaudampfschifffahrtsgesellschaft am Morgen"), "Donaudampfschifffahrtsgesellschaft", chars);
    }
  });

  it("library grid: picture and upload tiles fit their titles, and refit when the width changes", async () => {
    const job = { id: "job-1", kind: "import", state: "processing", progress: 0.5, title: ROOF, preview: "", image: null, problem: null } as unknown as UploadJob;
    const grid = await mountGrid([
      { kind: "image", key: "img-0", image: image(0, ROOF) },
      { kind: "image", key: "img-1", image: image(1, "Hafen") },
      { kind: "job", key: "job-1", job },
    ]);
    const name = (key: string): string => cell(grid, key).querySelector(".caption .name")!.textContent ?? "";
    expect(name("img-0")).toBe("Dachterrasse mit Blick über die…");
    expect(name("job-1")).toBe("Dachterrasse mit Blick über die…");
    expect(name("img-1")).toBe("Hafen");
    CHARS = 24;
    grid.requestUpdate();
    await grid.updateComplete;
    expect(name("img-0")).toBe("Dachterrasse mit Blick über die Altstadt im…");
    CHARS = 28;
    grid.requestUpdate();
    await grid.updateComplete;
    expect(name("img-0")).toBe(ROOF);
  });

  it("library grid: a renamed picture refits to its new title", async () => {
    const grid = await mountGrid([{ kind: "image", key: "img-0", image: image(0, ROOF) }]);
    grid.items = [{ kind: "image", key: "img-0", image: image(0, "Hafen") }];
    await grid.updateComplete;
    expect(cell(grid, "img-0").querySelector(".caption .name")!.textContent).toBe("Hafen");
  });

  it("import sheet: captions fit on open and refit when the window resizes", async () => {
    const sheet = document.createElement("lib-import") as LibImport;
    sheet.browse = async () => ({
      title: "root",
      media_content_id: "root",
      media_class: "directory",
      can_expand: true,
      can_play: false,
      children: [ROOF, "Hafen"].map((title, n) => ({ title: `${title}.jpg`, media_content_id: `m/${n}`, media_class: "image", can_expand: false, can_play: true, thumbnail: null })),
    });
    document.body.append(sheet);
    sheet.open = true;
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
    await sheet.updateComplete;
    const caps = (): string[] => [...sheet.shadowRoot!.querySelectorAll(".cap")].map((c) => c.textContent ?? "");
    expect(caps()).toEqual(["Dachterrasse mit Blick über die…", "Hafen"]);
    CHARS = 12;
    window.dispatchEvent(new Event("resize"));
    expect(caps()).toEqual(["Dachterrasse mit Blick…", "Hafen"]);
    sheet.remove();
    CHARS = 60;
    window.dispatchEvent(new Event("resize"));
    expect(caps()).toEqual(["Dachterrasse mit Blick…", "Hafen"]);
  });
});

describe("fixture spelling", () => {
  it("spells the still life title with three l (Stillleben), never the old Stilleben", async () => {
    const { imageEntry } = await import("../../src/data/fixtures");
    const titles = Array.from({ length: 40 }, (_, i) => imageEntry(i, Date.parse("2026-12-10T12:00:00Z")).title);
    expect(titles).toContain("Stillleben mit Birnen");
    expect(titles.join("|")).not.toMatch(/Stilleben/);
  });
});
