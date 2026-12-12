// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DE, EN } from "../src/views/frames/strings";
import * as ui from "../src/views/frames/ui";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-shows";
import "../src/views/frames/battery-overview";

/** Frames polish: type roles, surfaces and copy that must stay consistent. */
const cssOf = (tag: string): string => ((customElements.get(tag) as unknown as typeof LitElement).elementStyles ?? []).map((x) => (x as { cssText: string }).cssText).join("\n");
const rule = (css: string, selector: string): string => {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
};

describe("frame detail type roles", () => {
  const css = cssOf("af-frame-detail");
  it("the battery percent is a figure, never the onboarding display face", () => {
    const r = rule(css, ".bat-pct");
    expect(r).toContain("var(--af-type-figure)");
    expect(r).toMatch(/font: var\(--af-type-figure\);\s*font-variant-numeric: tabular-nums;/);
    expect(css).not.toContain("--af-type-display");
  });
  it("the picture title under the frame uses the large picture role", () => {
    expect(rule(css, ".picture")).toContain("var(--af-type-picture-lg)");
  });
  it("the shows row leads with a bare icon, no grey tile", () => {
    const shows = cssOf("af-frame-shows");
    expect(css).not.toContain(".next-thumb");
    expect(rule(shows, "af-icon.lead")).not.toContain("background");
  });
});

describe("battery overview shares one inset", () => {
  it("the rows hang by the row inset so their tracks meet the axis", () => {
    expect(rule(cssOf("af-battery-overview"), ".rows")).toContain("margin-inline: calc(-1 * var(--af-row-inset))");
    // no magic offset for af-list-item's trailing slot: the axis is a row of the same list
    expect(cssOf("af-battery-overview")).not.toContain("--af-lead-gap");
  });
  it("the axis is a static row of the same list, so it shares the rows' geometry by construction", async () => {
    const el = document.createElement("af-battery-overview") as HTMLElement & { rows: unknown[]; now: number; updateComplete: Promise<boolean> };
    el.now = Date.UTC(2026, 11, 12);
    el.rows = [
      { deviceId: "a", name: "A", level: 80, gen: null, runtime: { status: "estimate", low: 200, high: 300, days: 250, capped: false } },
      { deviceId: "b", name: "B", level: 40, gen: null, runtime: { status: "estimate", low: 90, high: 140, days: 110, capped: false } },
    ];
    document.body.append(el);
    await el.updateComplete;
    const axis = el.shadowRoot!.querySelector(".axis");
    expect(axis, "axis drawn").not.toBeNull();
    const item = axis!.closest("af-list-item");
    expect(item?.hasAttribute("static")).toBe(true);
    expect(item?.parentElement?.classList.contains("rows")).toBe(true);
    expect(item?.getAttribute("aria-hidden")).toBe("true");
    el.remove();
  });
});

describe("tickets on the frame page are in-page cards", () => {
  const css = cssOf("af-frame-detail");
  it("flat ticket with the card border, no float shadow", () => {
    const r = rule(css, ".notices af-ticket");
    expect(r).toContain("border: var(--af-border)");
    expect(r).toContain("border-radius: var(--af-radius-md)");
    expect(r).toContain("overflow: clip");
    expect(r).not.toContain("shadow");
    const src = readFileSync(join(__dirname, "../src/views/frames/frame-detail.ts"), "utf8");
    expect(src).toContain("<af-ticket flat no-frame");
    expect(src).not.toMatch(/<af-ticket(?![^>]*\bflat\b)[^>]*>/);
  });
});

describe("frames helpers", () => {
  it("keeps no height disclosure and no entrance stagger", () => {
    expect("disclose" in ui).toBe(false);
    expect("stagger" in ui).toBe(false);
  });
  it("sending a picture from the list raises no success toast (the dock carries delivery)", () => {
    const src = readFileSync(join(__dirname, "../src/views/frames/frames-view.ts"), "utf8");
    expect(src).not.toContain("frames.sending");
    expect(src).toContain('trailing-icon="external"');
    expect(src).not.toMatch(/icon="external"(?<!trailing-icon="external")/);
  });
});

describe("frames copy", () => {
  it("one term per concept", () => {
    expect(DE["frames.bat.sNone"]).toBe(DE["frames.bat.sCollecting"]);
    expect(EN["frames.bat.sNone"]).toBe(EN["frames.bat.sCollecting"]);
    expect(DE["frames.bat.hNone"]).toMatch(/^Noch keine Prognose\./);
    expect(EN["frames.bat.hNone"]).toMatch(/^No forecast yet\./);
    expect(DE["frames.menu.pause"]).toBe("Diashow pausieren");
    expect(DE["frames.menu.resume"]).toBe("Diashow fortsetzen");
    expect(EN["frames.notice.restore"]).toBe("Back now");
  });
  it("'back now' reads the same on the frame page and on the wall until one shared key exists", async () => {
    const wall = await import("../src/i18n");
    await import("../src/views/wall/strings");
    expect(DE["frames.notice.restore"]).toBe(wall.dictionaries.de["wall.restore"]);
    expect(EN["frames.notice.restore"]).toBe(wall.dictionaries.en["wall.restore"]);
  });
  it("times stand bare, without Uhr", () => {
    expect(DE["frames.bat.hRising"]).not.toContain("Uhr");
  });
  it("one offline frame is one sentence", () => {
    expect(DE["frames.head.since"]).toBeUndefined();
    expect(DE["frames.head.oneOffline"]).toBe("{name} ist seit {time} offline.");
    expect(EN["frames.head.oneOffline"]).toBe("{name} has been offline since {time}.");
  });
});
