// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AfSegmented, type SegmentOption } from "../src/components/af-segmented";
import { translateXOf } from "../src/components/indicator";
import "../src/components/af-segmented";

/** Every option 100 px wide with a 60 px label starting 20 px into it, the track starting at 0. */
const SEG = 100;
const LABEL = 60;
const LEAD = 20;

interface FakeAnim {
  el: Element;
  frames: Keyframe[];
  playState: string;
  cancel: () => void;
}

let anims: FakeAnim[] = [];

beforeEach(() => {
  anims = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const button = this.closest("button");
    const buttons = this.getRootNode() instanceof ShadowRoot ? [...(this.getRootNode() as ShadowRoot).querySelectorAll("button")] : [];
    const i = button ? buttons.indexOf(button) : -1;
    const isLabel = this.classList.contains("label");
    const left = i >= 0 ? i * SEG + (isLabel ? LEAD : 0) : 0;
    const width = i >= 0 ? (isLabel ? LABEL : SEG) : this.classList.contains("track") ? SEG * buttons.length : 0;
    return { left, width, top: 0, height: 44, right: left + width, bottom: 44, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("mark") ? 1 : 0;
  });
  HTMLElement.prototype.animate = vi.fn(function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null) {
    const a: FakeAnim = {
      el: this,
      frames: frames as Keyframe[],
      playState: "running",
      cancel: vi.fn(() => {
        a.playState = "idle";
      }),
    };
    anims.push(a);
    return a as unknown as Animation;
  }) as unknown as typeof HTMLElement.prototype.animate;
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const OPTIONS: SegmentOption[] = [
  { id: "a", label: "Alle" },
  { id: "b", label: "Zeitleiste", icon: "calendar" },
  { id: "c", label: "Nächste" },
];

async function mount(value: string, options: SegmentOption[] = OPTIONS): Promise<AfSegmented> {
  const el = document.createElement("af-segmented") as AfSegmented;
  el.options = options;
  el.value = value;
  el.label = "Ansicht";
  document.body.append(el);
  await el.updateComplete;
  return el;
}

const parts = (el: AfSegmented) => ({
  mark: el.shadowRoot!.querySelector<HTMLElement>(".mark")!,
  buttons: [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>("button")],
});
const slides = (el: Element) => anims.filter((a) => a.el === el && a.frames.some((f) => "transform" in f));
const cssOf = (): string =>
  [AfSegmented.styles]
    .flat(Infinity)
    .map((s) => (s as { cssText: string }).cssText)
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

describe("af-segmented (rail and ink mark)", () => {
  it.each(OPTIONS.map((o, i) => [o.id, i] as const))("option %s chosen: checked, focusable, the mark under its label", async (id, i) => {
    const el = await mount(id);
    const { mark, buttons } = parts(el);
    expect(buttons.map((b) => b.getAttribute("aria-checked"))).toEqual(OPTIONS.map((o) => String(o.id === id)));
    expect(buttons.map((b) => b.tabIndex)).toEqual(OPTIONS.map((o) => (o.id === id ? 0 : -1)));
    // translateX(label left) scaleX(label width): the mark is as wide as the chosen label
    expect(mark.style.transform).toBe(`translateX(${i * SEG + LEAD}px) scaleX(${LABEL})`);
    expect(mark.style.opacity).toBe("1");
    expect(slides(mark)).toHaveLength(0);
  });

  it("hands an option's tip to its button as data-tip, and only that option's", async () => {
    const el = await mount("a", [
      { id: "a", label: "Foto", tip: "Foto ansehen" },
      { id: "b", label: "Rahmen" },
    ]);
    const { buttons } = parts(el);
    expect(buttons[0]!.dataset.tip).toBe("Foto ansehen");
    expect(buttons[1]!.hasAttribute("data-tip")).toBe(false);
  });

  it("has no thumb, no fill and no border but the rail", async () => {
    const el = await mount("a");
    expect(el.shadowRoot!.querySelector(".thumb")).toBeNull();
    const css = cssOf();
    expect(css).not.toMatch(/\.thumb|--af-layer-/);
    const group = /\.group \{([^}]*)\}/.exec(css)![1]!;
    expect(group).toMatch(/border-bottom: var\(--af-line-w\) solid var\(--af-mark-rail\)/);
    expect(group).not.toMatch(/background|border:|border-radius/);
    // the chosen option is ink at 600, the rest in --af-rest
    expect(css).toMatch(/\.track button\[aria-checked="true"\] \{[^}]*color: var\(--af-text\)[^}]*font: var\(--af-type-ui-strong\)/);
    expect(css).toMatch(/ button \{[^}]*color: var\(--af-rest\)/);
  });

  it("draws the chosen icon filled", async () => {
    const el = await mount("b");
    expect([...el.shadowRoot!.querySelectorAll("af-icon")].map((i) => i.hasAttribute("filled"))).toEqual([true]);
    const other = await mount("a");
    expect(other.shadowRoot!.querySelector("af-icon")!.hasAttribute("filled")).toBe(false);
  });

  it("clicking another option chooses it, emits once and slides the mark", async () => {
    const el = await mount("a");
    const seen: string[] = [];
    el.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string>).detail));
    const { mark, buttons } = parts(el);
    buttons[2]!.click();
    await el.updateComplete;
    expect(seen).toEqual(["c"]);
    expect(el.value).toBe("c");
    const [slide] = slides(mark);
    expect(slide!.frames.map((f) => translateXOf(String(f.transform)))).toEqual([LEAD, 2 * SEG + LEAD]);
    // fill none: the end state is the inline transform, nothing keeps painting an old frame
    expect(mark.style.transform).toContain(`${2 * SEG + LEAD}px`);
    buttons[2]!.click();
    await el.updateComplete;
    expect(seen).toEqual(["c"]);
  });

  it("under reduced motion the mark jumps: no slide", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    const el = await mount("a");
    const { mark, buttons } = parts(el);
    buttons[1]!.click();
    await el.updateComplete;
    expect(slides(mark)).toHaveLength(0);
    expect(translateXOf(mark.style.transform)).toBe(SEG + LEAD);
  });

  it("a disabled option is shown but never chosen, by click or by keys, and says why", async () => {
    const options: SegmentOption[] = [
      { id: "a", label: "A" },
      { id: "b", label: "B", disabled: true, disabledReason: "Gemischt gibt es erst ab zwei Rahmen." },
      { id: "c", label: "C" },
    ];
    const el = await mount("a", options);
    const seen: string[] = [];
    el.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string>).detail));
    const { buttons } = parts(el);
    expect(buttons.map((b) => b.getAttribute("aria-disabled"))).toEqual([null, "true", null]);
    // the reason is visible under the group on every device and linked
    const reason = el.shadowRoot!.querySelector(".reason")!;
    expect(reason.textContent).toBe("Gemischt gibt es erst ab zwei Rahmen.");
    expect(buttons[1]!.getAttribute("aria-describedby")).toBe(reason.id);
    expect(el.shadowRoot!.getElementById(reason.id)).toBe(reason);
    buttons[1]!.dispatchEvent(new MouseEvent("click"));
    await el.updateComplete;
    expect(el.value).toBe("a");
    // arrows step over it, both ways
    buttons[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    await el.updateComplete;
    expect(el.value).toBe("c");
    parts(el).buttons[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
    await el.updateComplete;
    expect(el.value).toBe("a");
    expect(seen).toEqual(["c", "a"]);
  });

  it("Home and End take the first and last enabled option, arrows wrap", async () => {
    const options: SegmentOption[] = [
      { id: "a", label: "A", disabled: true },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
      { id: "d", label: "D", disabled: true },
    ];
    const el = await mount("b", options);
    const key = async (k: string): Promise<string> => {
      const i = options.findIndex((o) => o.id === el.value);
      parts(el).buttons[i]!.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
      await el.updateComplete;
      return el.value;
    };
    expect(await key("End")).toBe("c");
    expect(await key("Home")).toBe("b");
    expect(await key("ArrowLeft")).toBe("c");
    expect(await key("ArrowRight")).toBe("b");
    expect(await key("ArrowDown")).toBe("c");
    expect(await key("ArrowUp")).toBe("b");
  });

  it("with no value the first enabled option takes the tab stop and no mark shows", async () => {
    const el = await mount("", [
      { id: "a", label: "A", disabled: true },
      { id: "b", label: "B" },
    ]);
    expect(parts(el).buttons.map((b) => b.tabIndex)).toEqual([-1, 0]);
    expect(parts(el).mark.style.transform).toBe("");
  });
});

describe("af-segmented variants", () => {
  const css = [AfSegmented.styles]
    .flat(Infinity)
    .map((s) => (s as { cssText: string }).cssText)
    .join("\n")
    .replace(/\s+/g, " ");

  it("cards: radios with icon, label and meta, the chosen one marked by the red rule only", async () => {
    const el = document.createElement("af-segmented") as AfSegmented;
    el.variant = "cards";
    el.options = [
      { id: "a", label: "Rahmen", icon: "frames", meta: "Direkt" },
      { id: "b", label: "Ort", meta: "Alle dort" },
    ];
    el.value = "b";
    document.body.append(el);
    await el.updateComplete;
    const cards = [...el.shadowRoot!.querySelectorAll(".cards button")];
    expect(cards.map((c) => c.getAttribute("aria-checked"))).toEqual(["false", "true"]);
    expect(cards[0]!.querySelector(".card-meta")!.textContent).toBe("Direkt");
    cards[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(el.value).toBe("a");
    expect(css).toMatch(/\.cards button::before \{[^}]*--af-selected-rule[^}]*opacity: 0/);
    expect(css).not.toMatch(/\.cards button\[aria-checked="true"\] \{[^}]*background/);
    el.remove();
  });

  it("multiple: aria-pressed toggles that collect their ids in values", async () => {
    const el = document.createElement("af-segmented") as AfSegmented;
    el.multiple = true;
    el.options = [
      { id: "mo", label: "Mo" },
      { id: "di", label: "Di" },
    ];
    el.values = ["mo"];
    const seen: string[][] = [];
    el.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string[]>).detail));
    document.body.append(el);
    await el.updateComplete;
    const b = [...el.shadowRoot!.querySelectorAll("button")];
    expect(b.map((x) => x.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    b[1]!.click();
    b[0]!.click();
    expect(seen).toEqual([["mo", "di"], ["di"]]);
    el.remove();
  });
});
