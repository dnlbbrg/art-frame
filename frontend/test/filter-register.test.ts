// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AfFilterRegister } from "../src/components/af-filter-register";
import "../src/components/af-filter-register";

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

const OPTIONS = [
  { id: "all", label: "Alle Bilder", count: 22 },
  { id: "a", label: "Familie", count: 8 },
  { id: "b", label: "Reisen", count: 6 },
  { id: "c", label: "Natur", count: 11 },
  { id: "d", label: "Abstrakt", count: 4 },
  { id: "e", label: "Urlaub 2026", count: 0 },
];

async function register(variant: "inline" | "list"): Promise<AfFilterRegister> {
  const el = document.createElement("af-filter-register") as AfFilterRegister;
  el.variant = variant;
  el.label = "Alben";
  el.options = OPTIONS;
  el.value = "all";
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = ([AfFilterRegister.styles].flat(Infinity) as { cssText?: string }[])
  .map((x) => x.cssText ?? "")
  .join(" ")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const rule = (selector: string): string => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
};

/** Give the inline row a fake geometry: `width` visible of `content`, scrolled to `left`. */
function geometry(row: HTMLElement, width: number, content: number, left: number): void {
  Object.defineProperty(row, "clientWidth", { configurable: true, value: width });
  Object.defineProperty(row, "scrollWidth", { configurable: true, value: content });
  Object.defineProperty(row, "scrollLeft", { configurable: true, value: left });
}

describe("filter register: scroll cue on the inline row (DIALOGS-PICKER-ALBUM-ROW)", () => {
  // every state the row can be in: fits, more to the right, more on both sides, scrolled to the end
  const states: { name: string; width: number; content: number; left: number; fits: boolean; scrolled: boolean }[] = [
    { name: "all options fit", width: 600, content: 600, left: 0, fits: true, scrolled: false },
    { name: "more to the right", width: 358, content: 640, left: 0, fits: false, scrolled: false },
    { name: "scrolled into the middle", width: 358, content: 640, left: 120, fits: false, scrolled: true },
    { name: "scrolled to the end", width: 358, content: 640, left: 282, fits: true, scrolled: true },
  ];
  for (const st of states) {
    it(`fades the edges it continues on: ${st.name}`, async () => {
      const el = await register("inline");
      const row = el.shadowRoot!.querySelector<HTMLElement>(".inline")!;
      geometry(row, st.width, st.content, st.left);
      row.dispatchEvent(new Event("scroll"));
      expect(row.classList.contains("fits")).toBe(st.fits);
      expect(row.classList.contains("scrolled")).toBe(st.scrolled);
    });
  }

  it("draws the right fade until measured, the left one once scrolled, both in the middle", () => {
    expect(rule(".inline")).toContain("--_fade: linear-gradient(90deg, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent)");
    expect(rule(".inline")).toContain("mask-image: var(--_fade)");
    expect(rule(".inline.fits")).toContain("--_fade: none");
    expect(rule(".inline.scrolled")).toContain("--_fade: linear-gradient(90deg, transparent, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent)");
    expect(rule(".inline.scrolled.fits")).toContain("--_fade: linear-gradient(90deg, transparent, var(--af-mask) var(--af-fade-edge))");
  });

  it("measures again when the row gets its size later (inside a sheet that is still opening)", async () => {
    const seen: ResizeObserverCallback[] = [];
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      constructor(cb: ResizeObserverCallback) {
        seen.push(cb);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    } as unknown as typeof ResizeObserver;
    try {
      const el = await register("inline");
      const row = el.shadowRoot!.querySelector<HTMLElement>(".inline")!;
      // laid out at zero width first: nothing to scroll, no fade
      geometry(row, 0, 0, 0);
      row.dispatchEvent(new Event("scroll"));
      expect(row.classList.contains("fits")).toBe(true);
      // then the sheet opens: the row is narrower than its options
      geometry(row, 358, 640, 0);
      for (const cb of seen) cb([], {} as ResizeObserver);
      expect(row.classList.contains("fits")).toBe(false);
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});

describe("filter register: list rows (DIALOGS-FILTER-TARGETS)", () => {
  it("keeps 36 px rows in a rail and takes the row height a sheet sets", async () => {
    expect(rule(".list button")).toContain("height: var(--af-register-row, var(--af-control-h))");
    const el = await register("list");
    expect(el.shadowRoot!.querySelectorAll(".list button").length).toBe(OPTIONS.length);
  });

  it("marks an option with a count of 0 so it reads as spent, never the current one", async () => {
    const el = await register("inline");
    const buttons = [...el.shadowRoot!.querySelectorAll("button")];
    expect(buttons.filter((b) => b.hasAttribute("data-empty")).map((b) => b.textContent)).toEqual([expect.stringContaining("Urlaub 2026")]);
    expect(rule('.inline button[aria-checked="false"][data-empty]')).toContain("--af-text-3");
  });

  it("hangs the narrow filter button by its blank so its glyph meets the content edge", () => {
    const view = readFileSync(join(process.cwd(), "src/views/frames/activity-view.ts"), "utf8");
    expect(view).toMatch(/\.filter-btn \{[^}]*margin-inline-end: calc\(\(var\(--af-icon-size\) - var\(--af-control-h\)\) \/ 2\)/);
  });
});
