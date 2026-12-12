// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { snapshot } from "../lab/gates/hover.mjs";

afterEach(() => {
  document.body.replaceChildren();
  delete (globalThis as { __afHover?: unknown }).__afHover;
});

describe("hover gate snapshot", () => {
  it("reads a trigger inside a tooltip but not the tooltip's tip", () => {
    // an icon button: its shadow holds a tooltip that wraps the real button; the tip lives in the tooltip's shadow
    const host = document.createElement("x-icon-button");
    document.body.append(host);
    const tooltip = document.createElement("af-tooltip");
    const button = document.createElement("button");
    tooltip.append(button);
    host.attachShadow({ mode: "open" }).append(tooltip);
    const tip = document.createElement("div");
    tip.className = "tip";
    tip.style.boxShadow = "0 2px 8px black";
    tooltip.attachShadow({ mode: "open" }).append(tip);
    (globalThis as { __afHover?: Element[] }).__afHover = [host];
    const records = snapshot(0) as string[][];
    // host, tooltip, button: three records, none for the tip and its shadow
    expect(records).toHaveLength(3);
    expect(records.map((r) => r[6])).not.toContain("0 2px 8px black");
  });
});
