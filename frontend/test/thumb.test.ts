// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { ImageEntry } from "../src/api/contract";
import { AfThumb } from "../src/components/af-thumb";
import "../src/components/af-thumb";

const made: AfThumb[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

const image = { image_url: "/i.webp", thumb_url: "/t.webp", avg_color: "#808080", edge_light: false, focal: [0.5, 0.5] } as unknown as ImageEntry;

async function thumb(attrs: Record<string, string> = {}): Promise<AfThumb> {
  const el = document.createElement("af-thumb") as AfThumb;
  el.image = image;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = AfThumb.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-thumb", () => {
  it("draws the picture through af-image with its thumbnail and average colour", async () => {
    const img = (await thumb()).shadowRoot!.querySelector("af-image")!;
    expect(img.getAttribute("thumb")).toBe("/t.webp");
    expect(img.getAttribute("avg-color")).toBe("#808080");
  });

  it("is a checkbox when selectable and a button otherwise, focusable on the host", async () => {
    const box = await thumb({ selectable: "", label: "Nebel" });
    expect(box.getAttribute("role")).toBe("checkbox");
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(box.getAttribute("aria-label")).toBe("Nebel");
    expect(box.tabIndex).toBe(0);
    expect((await thumb()).getAttribute("role")).toBe("button");
  });

  it("toggles on a click in selection mode and only activates outside it", async () => {
    const el = await thumb({ selectable: "", selecting: "" });
    const toggles: boolean[] = [];
    let activated = 0;
    el.addEventListener("af-toggle", (e) => toggles.push((e as CustomEvent<{ selected: boolean }>).detail.selected));
    el.addEventListener("af-activate", () => (activated += 1));
    el.click();
    await el.updateComplete;
    expect(toggles).toEqual([true]);
    expect(el.hasAttribute("selected")).toBe(true);
    expect(el.getAttribute("aria-checked")).toBe("true");
    el.removeAttribute("selecting");
    el.selecting = false;
    el.click();
    expect(activated).toBe(1);
    expect(toggles).toEqual([true]);
  });

  it("selects with the neutral ring and the stepped in picture, never red or a wash", () => {
    expect(css).toMatch(/:host\(\[selected\]:not\(\[bare\]\)\) \.media \{ transform: scale\(var\(--af-select-scale\)\)/);
    expect(css).toMatch(/\.frame::after \{[^}]*box-shadow: var\(--af-ring-select\)/);
    expect(css).toMatch(/:host\(:focus-visible\) \{[^}]*box-shadow: var\(--af-picture-focus-ring\)/);
    expect(css).not.toMatch(/--af-accent|selected-rule|selected-wash/);
  });
});

describe("af-thumb as an option tile", () => {
  async function group(n: number, chosen = -1): Promise<AfThumb[]> {
    const box = document.createElement("div");
    box.setAttribute("role", "radiogroup");
    const items = Array.from({ length: n }, (_, i) => {
      const el = document.createElement("af-thumb") as AfThumb;
      el.radio = true;
      el.selected = i === chosen;
      box.append(el);
      return el;
    });
    document.body.append(box);
    made.push(box as unknown as AfThumb);
    await Promise.all(items.map((i) => i.updateComplete));
    return items;
  }

  it("is a radio with aria-checked and one tab stop: the chosen tile, else the first", async () => {
    const none = await group(3);
    expect(none.map((i) => i.getAttribute("role"))).toEqual(["radio", "radio", "radio"]);
    expect(none.map((i) => i.tabIndex)).toEqual([0, -1, -1]);
    const some = await group(3, 2);
    expect(some.map((i) => i.getAttribute("aria-checked"))).toEqual(["false", "false", "true"]);
    expect(some.map((i) => i.tabIndex)).toEqual([-1, -1, 0]);
  });

  it("moves and chooses with the arrow keys, wrapping at the end", async () => {
    const items = await group(3, 2);
    const chosen: number[] = [];
    items.forEach((el, i) => el.addEventListener("click", () => chosen.push(i)));
    items[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    items[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    expect(chosen).toEqual([0, 2]);
  });

  it("is a toggle with aria-pressed when pressed, and passes double clicks and pointer events through", async () => {
    const el = await thumb({ pressed: "", selected: "" });
    expect(el.getAttribute("aria-pressed")).toBe("true");
    expect(el.hasAttribute("aria-checked")).toBe(false);
    let seen = "";
    el.addEventListener("dblclick", () => (seen += "d"));
    el.addEventListener("pointerdown", () => (seen += "p"));
    el.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(seen).toBe("dp");
  });

  it("swallows a click while disabled and takes no tab stop", async () => {
    const el = await thumb({ disabled: "" });
    let clicks = 0;
    el.addEventListener("click", () => (clicks += 1));
    el.click();
    expect(clicks).toBe(0);
    expect(el.tabIndex).toBe(-1);
    expect(el.getAttribute("aria-disabled")).toBe("true");
  });

  it("draws slotted media instead of a picture, and nothing of a box when bare", async () => {
    const el = document.createElement("af-thumb") as AfThumb;
    el.bare = true;
    document.body.append(el);
    made.push(el);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector("af-image")).toBeNull();
    expect(el.shadowRoot!.querySelector('slot[name="media"]')).not.toBeNull();
    expect(css).toMatch(/:host\(\[bare\]\) \.media::after, :host\(\[bare\]\) \.check, :host\(\[bare\]\) \.overlay \{ display: none;/);
  });
});
