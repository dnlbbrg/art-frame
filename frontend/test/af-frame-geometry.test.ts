// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AfFrame } from "../src/components/af-frame";
import "../src/components/af-frame";

afterEach(() => {
  document.body.innerHTML = "";
});

async function frame(props: Partial<AfFrame>): Promise<AfFrame> {
  const el = document.createElement("af-frame") as AfFrame;
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}
/** The drawing's numbers sit on .frame; "width" is the drawn width when a scale is set. */
const v = (el: AfFrame, name: string): string => el.shadowRoot!.querySelector<HTMLElement>(".frame")!.style.getPropertyValue(name);

describe("af-frame geometry", () => {
  it("Gen 1 draws the mat board and a centred window", async () => {
    const el = await frame({ gen: 1, size: "13.3", orientation: "landscape" });
    expect(el.shadowRoot?.querySelector(".frame.has-board .board")).toBeTruthy();
    expect(v(el, "--_W")).toBe("410");
    expect(v(el, "--_H")).toBe("310");
    // (410 - 266) / 2 = 72 mm of 410, (310 - 198) / 2 = 56 mm of 310
    expect(v(el, "--_wl")).toBe(`${((72 / 410) * 100).toFixed(3)}%`);
    expect(v(el, "--_wt")).toBe(`${((56 / 310) * 100).toFixed(3)}%`);
    expect(v(el, "--_ww")).toBe(`${((266 / 410) * 100).toFixed(3)}%`);
  });

  it("one millimetre of the real frame is a custom property for the drawing in its children", async () => {
    expect(v(await frame({ gen: 2, size: "13.3", orientation: "landscape" }), "--_mm")).toBe("calc(100cqw / 335)");
  });

  it("Gen 2 draws no board and the window at the 33 mm face", async () => {
    const el = await frame({ gen: 2, size: "13.3", orientation: "portrait" });
    expect(el.shadowRoot?.querySelector(".board")).toBeNull();
    expect(el.shadowRoot?.querySelector(".frame.stepped")).toBeTruthy();
    expect(v(el, "--_W")).toBe("267");
    expect(v(el, "--_wl")).toBe(`${((33 / 267) * 100).toFixed(3)}%`);
    expect(v(el, "--_wt")).toBe(`${((33 / 335) * 100).toFixed(3)}%`);
    expect(v(el, "--_f")).toBe(`max(var(--af-bezel-edge-w), ${((33 / 267) * 100).toFixed(3)}cqw)`);
  });

  it("scale sets the host width to outer mm times scale", async () => {
    const gen1 = await frame({ gen: 1, size: "13.3", orientation: "landscape", scale: 96 / 410 });
    const gen2 = await frame({ gen: 2, size: "13.3", orientation: "landscape", scale: 96 / 410 });
    expect(Number.parseFloat(v(gen1, "width"))).toBeCloseTo(96, 2);
    expect(Number.parseFloat(v(gen2, "width"))).toBeCloseTo((335 * 96) / 410, 2);
  });

  it("scale 0 fills the container", async () => {
    const el = await frame({ gen: 2, scale: 0 });
    expect(v(el, "width")).toBe("");
    expect(el.hasAttribute("scaled")).toBe(false);
  });

  it("a parent that binds the host's style attribute keeps the drawing", async () => {
    const el = await frame({ gen: 1, size: "13.3", orientation: "landscape", scale: 96 / 410 });
    // the detail stage and the wall set the host's style attribute on every render
    el.setAttribute("style", "--frame-w: 300px");
    el.hairlineFill = 0.5;
    await el.updateComplete;
    el.setAttribute("style", "--frame-w: 310px");
    expect(v(el, "--_W")).toBe("410");
    expect(v(el, "--_face")).toBe("var(--af-frame-black)");
    expect(Number.parseFloat(v(el, "width"))).toBeCloseTo(96, 2);
    expect(el.hasAttribute("scaled")).toBe(true);
  });

  it("color picks the colour token, default is the factory colour of gen", async () => {
    expect(v(await frame({ gen: 1 }), "--_face")).toBe("var(--af-frame-black)");
    expect(v(await frame({ gen: 2 }), "--_face")).toBe("var(--af-frame-walnut)");
    expect(v(await frame({ gen: 1, color: "other" }), "--_hi")).toBe("var(--af-frame-other-hi)");
    expect((await frame({ gen: 2, color: "other" })).shadowRoot?.querySelector(".frame.other:not(.stepped)")).toBeTruthy();
    // a frame that does not exist for the generation is drawn as the factory frame
    expect(v(await frame({ gen: 2, color: "black" }), "--_face")).toBe("var(--af-frame-walnut)");
  });

  it("the face stays at least 1 px at badge size and the host keeps the one scale, with no floor", async () => {
    const tiny = await frame({ gen: 2, size: "7.1", orientation: "landscape", scale: 16 / 910 });
    expect(v(tiny, "--_f")).toMatch(/^max\(var\(--af-bezel-edge-w\), /);
    expect(Number.parseFloat(v(tiny, "width"))).toBeCloseTo((208 * 16) / 910, 2);
  });

  it("Gen 1 portrait and landscape swap the outer frame and the mat window", async () => {
    const portrait = await frame({ gen: 1, size: "7.3", orientation: "portrait" });
    expect([v(portrait, "--_W"), v(portrait, "--_H")]).toEqual(["200", "250"]);
    expect(v(portrait, "--_ww")).toBe(`${((90 / 200) * 100).toFixed(3)}%`);
    expect(v(portrait, "--_wh")).toBe(`${((154 / 250) * 100).toFixed(3)}%`);
    const big = await frame({ gen: 1, size: "31.5", orientation: "landscape" });
    expect(v(big, "--_wl")).toBe(`${((110 / 910) * 100).toFixed(3)}%`);
  });

  it("Gen 2 portrait and landscape keep the 33 mm face on both axes of every size", async () => {
    for (const size of ["7.1", "13.3", "31.5"] as const) {
      for (const orientation of ["portrait", "landscape"] as const) {
        const el = await frame({ gen: 2, size, orientation });
        const W = Number(v(el, "--_W"));
        const H = Number(v(el, "--_H"));
        expect(v(el, "--_wl")).toBe(`${((33 / W) * 100).toFixed(3)}%`);
        expect(v(el, "--_wt")).toBe(`${((33 / H) * 100).toFixed(3)}%`);
      }
    }
  });

  describe("the outline of a swapped frame and the mat cut (computed cascade)", () => {
    // distinct values so each computed box-shadow tells which token drew it
    const tokens = (): void => {
      const s = document.createElement("style");
      s.textContent =
        ":root{--af-rule-w: 2px; --af-frame-other-line: rgb(1, 2, 3); --af-frame-ring: rgb(4, 5, 6); --af-shadow-frame: 0 2px 3px rgb(7, 8, 9); --af-frame-mat-cut: rgb(10, 11, 12); --af-frame-mat: rgb(13, 14, 15)}";
      document.head.append(s);
    };
    const shadowOf = (el: AfFrame, sel: string): string => getComputedStyle(el.shadowRoot!.querySelector(sel)!).boxShadow;

    it("a Gen 1 other frame outlines its window, not the mat cut", async () => {
      tokens();
      const el = await frame({ gen: 1, color: "other" });
      expect(shadowOf(el, ".screen")).toContain("rgb(1, 2, 3)");
      // 2 px, so the outline reads as the edge of a frame on a wall photo too
      expect(shadowOf(el, ".screen")).toMatch(/2px/);
      expect(shadowOf(el, ".screen")).not.toContain("rgb(10, 11, 12)");
      // a factory Gen 1 keeps the mat cut
      expect(shadowOf(await frame({ gen: 1 }), ".screen")).toContain("rgb(10, 11, 12)");
    });

    it("the frame is not styled as the mat board it holds", async () => {
      tokens();
      const el = await frame({ gen: 1 });
      const box = getComputedStyle(el.shadowRoot!.querySelector(".frame")!);
      expect(box.position).toBe("relative");
      expect(box.boxShadow).toContain("rgb(4, 5, 6)");
      expect(box.boxShadow).not.toContain("inset");
    });

    it("every box-shadow on the frame draws its edge from --_ring, which an other frame sets to the outline", () => {
      const css = (customElements.get("af-frame") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
      const rules = css
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("}")
        .map((block) => block.split("{"))
        .filter(([sel, body]) => sel && body && /\.frame(?![\w.-]* \S)/.test(sel.trim().split(",").pop()!) && /box-shadow/.test(body));
      expect(rules.length).toBeGreaterThanOrEqual(4);
      // with a shadow or focus on top, the outline of a swapped frame must survive
      for (const [sel, body] of rules) expect(body, sel).toMatch(/0 0 0 var\(--af-frame-ring-w, var\(--af-line-w\)\) var\(--_ring\)/);
      expect(css).toMatch(/\.frame\.other\s*\{\s*--_ring:\s*var\(--af-frame-other-line\)/);
    });
  });

  it("a swapped frame is an outline only: no board, no filled face", async () => {
    const gen1 = await frame({ gen: 1, color: "other" });
    expect(gen1.shadowRoot?.querySelector(".board")).toBeNull();
    expect(gen1.shadowRoot?.querySelector(".frame.other")).toBeTruthy();
    const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8");
    for (const name of ["other", "other-hi", "other-lo"]) expect(tokens).toMatch(new RegExp(`--af-frame-${name}:\\s*transparent;`));
  });

  it("the delivery progress is a bar under the frame on a track of its own colour, never on the picture", async () => {
    const s = document.createElement("style");
    s.textContent = ":root{--af-mat: rgb(255, 255, 255); --af-space-1: 4px}";
    document.head.append(s);
    const el = await frame({ gen: 2, hairline: "rgb(0, 0, 0)", hairlineFill: 0.5 });
    const node = el.shadowRoot!.querySelector<HTMLElement>(".hairline")!;
    // outside the frame drawing, below the host, as wide as the outer frame
    expect(node.closest(".frame")).toBeNull();
    const bar = getComputedStyle(node);
    expect(bar.top).toMatch(/^calc\(100% \+ \d+px\)$/);
    expect([bar.left, bar.right]).toEqual(["0px", "0px"]);
    // never the white track that read as a white rim at the foot of the frame
    expect(bar.backgroundColor).not.toBe("rgb(255, 255, 255)");
    expect(node.style.getPropertyValue("--hairline")).toBe("rgb(0, 0, 0)");
    expect(node.style.getPropertyValue("--hairline-fill")).toBe("0.5");
    const css = (customElements.get("af-frame") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
    expect(css).toMatch(/\.hairline::before\s*\{[^}]*background:\s*var\(--hairline\)/);
    const track = /\.hairline\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(track).toMatch(/background:\s*color-mix\(in srgb, var\(--hairline\) var\(--af-sweep-track-share\), transparent\)/);
    expect(track).not.toMatch(/--af-mat|box-shadow/);
  });

  it("the digital mat stays inside the window", async () => {
    // 10 % of the shorter window side (198 mm) in units of the outer width (410 mm)
    const el = await frame({ gen: 1, size: "13.3", orientation: "landscape", mat: 10 });
    expect(v(el, "--_mat")).toBe(`${((10 * 198) / 410).toFixed(3)}cqw`);
    expect(Number.parseFloat(v(el, "--_mat"))).toBeLessThan((198 / 410) * 50);
  });
});

describe("Gen 1 on the dark stage (the black aluminium edge reads)", () => {
  it("the dark theme's rim light outside the face holds 3 : 1 against the face and the stage", () => {
    const css = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8");
    const dark = css.slice(css.indexOf("--af-surface-stage: #303030"));
    const hex = (name: string, from: string): number => Number.parseInt(new RegExp(`${name}:\\s*#([0-9a-f]{2})`).exec(from)![1]!, 16);
    const stage = hex("--af-surface-stage", dark);
    const face = hex("--af-frame-black", css);
    const alpha = Number(/--af-frame-ring:\s*rgb\(255 255 255 \/ ([\d.]+)\)/.exec(dark)![1]);
    const rim = stage + alpha * (255 - stage);
    const lum = (c: number): number => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const ratio = (a: number, b: number): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(ratio(rim, face)).toBeGreaterThanOrEqual(3);
    expect(ratio(rim, stage)).toBeGreaterThanOrEqual(3);
  });

  it("the rim light is 2 px wide on the dark theme, so it holds on a small list card", () => {
    const css = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8");
    const dark = css.slice(css.indexOf("--af-surface-stage: #303030"));
    expect(/--af-frame-ring-w:\s*2px/.exec(dark)).not.toBeNull();
    const el = readFileSync(join(__dirname, "../src/components/af-frame-moulding-styles.ts"), "utf8");
    expect(el).toContain("0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring)");
  });

  it("offline puts one round mark in the middle of the picture and keeps the grey filter", async () => {
    const el = await frame({ state: "offline" });
    expect(el.shadowRoot!.querySelectorAll(".screen > .chip af-icon[name='offline']")).toHaveLength(1);
    expect((await frame({ state: "idle" })).shadowRoot!.querySelector(".chip")).toBeNull();
    const css = readFileSync(join(__dirname, "../src/components/af-frame-mat-styles.ts"), "utf8");
    const chip = css.slice(css.indexOf("  .chip {"), css.indexOf("  .chip af-icon"));
    expect(chip).toMatch(/left: 50%;[\s\S]*top: 50%;[\s\S]*translate: -50% -50%;/);
    expect(chip).toContain("border-radius: var(--af-radius-round)");
    expect(css).toMatch(/\[state="offline"\]\) \.layer \{\s*filter: grayscale\(0\.6\) contrast\(0\.92\)/);
  });
});
