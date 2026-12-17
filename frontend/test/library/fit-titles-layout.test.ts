// @vitest-environment happy-dom
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fitTitle, fitTitles } from "../../src/views/library/fit-title";

/**
 * Fitting titles reads layout after writing text. Alternating write and read per title lays the
 * grid out once per title; the fit does its writes first and reads after, a few layouts in all.
 */
describe("fitting many titles", () => {
  const CHARS = 20;
  const LINE = 16;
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
  /** "w" for each text write, "r" for each layout read, in order. */
  let ops: string[] = [];
  const isBox = (el: HTMLElement): boolean => el.dataset.title !== undefined;
  const textContent = ((): PropertyDescriptor => {
    for (let p: object | null = HTMLElement.prototype; p; p = Object.getPrototypeOf(p)) {
      const found = Object.getOwnPropertyDescriptor(p, "textContent");
      if (found) return found;
    }
    throw new Error("no textContent");
  })();
  const proto = HTMLElement.prototype;

  beforeAll(() => {
    const read = (el: HTMLElement, value: () => number): number => {
      if (isBox(el)) ops.push("r");
      return isBox(el) ? value() : 0;
    };
    Object.defineProperty(proto, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return read(this, () => lines(this.textContent ?? "") * LINE);
      },
    });
    Object.defineProperty(proto, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return read(this, () => Math.min(2, lines(this.textContent ?? "")) * LINE);
      },
    });
    Object.defineProperty(proto, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return read(this, () => CHARS * 8);
      },
    });
    Object.defineProperty(proto, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return read(this, () => Math.max(0, ...(this.textContent ?? "").split(/\s+/).map((w) => w.length)) * 8);
      },
    });
    Object.defineProperty(proto, "textContent", {
      configurable: true,
      get(this: HTMLElement) {
        return textContent.get!.call(this);
      },
      set(this: HTMLElement, value: string) {
        if (isBox(this)) ops.push("w");
        textContent.set!.call(this, value);
      },
    });
  });
  afterAll(() => {
    for (const k of ["scrollHeight", "clientHeight", "clientWidth", "scrollWidth"]) delete (proto as unknown as Record<string, unknown>)[k];
    delete (proto as unknown as Record<string, unknown>).textContent;
  });

  /** How often layout is computed: a read straight after a write. */
  const layouts = (): number => ops.filter((op, i) => op === "r" && ops[i - 1] === "w").length;

  const TITLES = Array.from({ length: 40 }, (_, n) => `Dachterrasse ${n} mit Blick über die Altstadt im Abendlicht von Samstag`);

  function grid(): HTMLElement {
    const root = document.createElement("div");
    for (const title of TITLES) {
      const el = document.createElement("span");
      el.dataset.title = title;
      root.append(el);
    }
    return root;
  }

  it("lays out a handful of times for forty long titles, not once per title", () => {
    const root = grid();
    ops = [];
    fitTitles(root);
    expect(layouts()).toBeLessThanOrEqual(8);
  });

  it("ends every title on the same words as fitting it alone", () => {
    const root = grid();
    fitTitles(root);
    const alone = TITLES.map((title) => {
      const el = document.createElement("span");
      el.dataset.title = title;
      fitTitle(el, title);
      return el.textContent;
    });
    expect([...root.querySelectorAll("span")].map((el) => el.textContent)).toEqual(alone);
    expect(alone.every((text) => text!.endsWith("…") && lines(text!) <= 2)).toBe(true);
  });
});
