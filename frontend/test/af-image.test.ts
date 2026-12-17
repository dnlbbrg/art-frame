// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfImage } from "../src/components/af-image";

afterEach(() => document.body.replaceChildren());

async function image(src: string, thumb = ""): Promise<{ el: AfImage; img: () => HTMLImageElement }> {
  const el = document.createElement("af-image") as AfImage;
  el.src = src;
  el.thumb = thumb;
  document.body.append(el);
  await el.updateComplete;
  return { el, img: () => el.shadowRoot!.querySelector("img")! };
}

describe("af-image fade (only a real load fades in)", () => {
  it("a first load starts hidden and fades in on load", async () => {
    const { el, img } = await image("/a.jpg");
    expect(img().className).toBe("");
    img().dispatchEvent(new Event("load"));
    await el.updateComplete;
    expect(img().className).toBe("loaded");
  });

  it("a picture loaded before shows in the first paint, without a transition", async () => {
    const first = await image("/b.jpg");
    first.img().dispatchEvent(new Event("load"));
    await first.el.updateComplete;
    const again = await image("/b.jpg");
    expect(again.img().className).toBe("loaded known");
    const css = [AfImage.styles]
      .flat(Infinity)
      .map((s) => (s as { cssText: string }).cssText)
      .join("\n");
    expect(css).toMatch(/img\.known\s*\{\s*transition:\s*none/);
  });

  it("a known thumbnail counts when it is the shown URL", async () => {
    const first = await image("", "/t.jpg");
    first.img().dispatchEvent(new Event("load"));
    await first.el.updateComplete;
    expect((await image("", "/t.jpg")).img().className).toBe("loaded known");
  });

  it("changing to an unknown picture fades again", async () => {
    const first = await image("/c.jpg");
    first.img().dispatchEvent(new Event("load"));
    await first.el.updateComplete;
    first.el.src = "/d.jpg";
    await first.el.updateComplete;
    expect(first.img().className).toBe("");
    first.el.src = "/c.jpg";
    await first.el.updateComplete;
    expect(first.img().className).toBe("loaded known");
  });

  it("a failed picture is never marked known", async () => {
    const { el, img } = await image("/e.jpg");
    img().dispatchEvent(new Event("error"));
    await el.updateComplete;
    expect((await image("/e.jpg")).img().className).toBe("");
  });
});

describe("af-image size variant", () => {
  it("a size attribute draws a square on one thumbnail token, none leaves the size to the parent", async () => {
    const { el } = await image("/s.jpg");
    const css = [AfImage.styles]
      .flat(Infinity)
      .map((s) => (s as { cssText: string }).cssText)
      .join("\n");
    for (const step of ["xs", "sm", "md", "lg"]) {
      expect(css).toMatch(new RegExp(`:host\\(\\[size="${step}"\\]\\)\\s*\\{\\s*width:\\s*var\\(--af-thumb-${step}\\);\\s*height:\\s*var\\(--af-thumb-${step}\\);`));
    }
    el.size = "md";
    await el.updateComplete;
    expect(el.getAttribute("size")).toBe("md");
    expect(new AfImage().size).toBe("");
  });
});
