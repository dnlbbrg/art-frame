// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfSkeleton } from "../src/components/af-skeleton";
import { AfFrame } from "../src/components/af-frame";
import { AfViewSkeleton } from "../src/components/af-view-skeleton";
import { shimmerStyles } from "../src/styles/base";

const cssOf = (c: unknown): string =>
  [(c as { styles: unknown }).styles]
    .flat(Infinity)
    .map((x) => (x as { cssText: string }).cssText)
    .join("\n");

describe("view skeleton", () => {
  it("draws the narrow wall too: section header with its button and two frame cards", async () => {
    const el = document.createElement("af-view-skeleton") as HTMLElement & { layout: string; updateComplete: Promise<boolean> };
    el.layout = "wall";
    document.body.append(el);
    try {
      await el.updateComplete;
      const root = el.shadowRoot!;
      expect(root.querySelector(".wall-row .row-head .btn")).not.toBeNull();
      expect(root.querySelectorAll(".wall-row .frames .frame")).toHaveLength(2);
    } finally {
      el.remove();
    }
  });

  it("draws the schedules page as the day line card and the list rows, no timeline", async () => {
    const el = document.createElement("af-view-skeleton") as HTMLElement & { layout: string; updateComplete: Promise<boolean> };
    el.layout = "schedules";
    document.body.append(el);
    try {
      await el.updateComplete;
      const root = el.shadowRoot!;
      expect(root.querySelector("af-skeleton.dayline")).not.toBeNull();
      expect(root.querySelector(".timeline")).toBeNull();
      expect(root.querySelectorAll(".row").length).toBeGreaterThan(0);
    } finally {
      el.remove();
    }
  });

  it("takes every length from tokens and writes range queries", () => {
    const css = ([AfViewSkeleton.styles].flat(Infinity).at(-1) as { cssText: string }).cssText;
    const body = css.replace(/@container[^{]*/g, "");
    expect(body).not.toMatch(/(?<![\w-])\d+(?:\.\d+)?(?:px|rem)\b/);
    expect(css).toContain("@container (width < 600px)");
    expect(css).toContain("@container (600px <= width < 1000px)");
  });

  it("the skeleton blocks use the one shared shimmer, not a copy", async () => {
    expect(cssOf(AfSkeleton)).toContain(shimmerStyles.cssText);
    expect(cssOf(AfSkeleton)).not.toContain("@keyframes shimmer");
    expect(cssOf(AfFrame)).toContain(shimmerStyles.cssText);
    expect(cssOf(AfFrame)).not.toContain("@keyframes shimmer");
    const el = document.createElement("af-skeleton");
    document.body.append(el);
    expect(el.hasAttribute("shimmer")).toBe(true);
    el.remove();
  });
});
