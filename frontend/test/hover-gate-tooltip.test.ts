// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain ESM script without types
import { cueDiff, snapshot } from "../lab/gates/hover.mjs";

afterEach(() => {
  vi.unstubAllGlobals();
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

  it("counts the layer a row paints behind a link as the link's cue", () => {
    // a frame item is a row whose hover layer is its ::before; the link in it has no paint of its own
    const row = document.createElement("article");
    const link = document.createElement("a");
    row.append(link);
    document.body.append(row);
    (globalThis as { __afHover?: Element[] }).__afHover = [link];
    let hovered = false;
    const real = globalThis.getComputedStyle.bind(globalThis);
    vi.stubGlobal("getComputedStyle", (n: Element, pseudo?: string) =>
      n === row && pseudo === "::before"
        ? { content: '""', backgroundColor: hovered ? "rgba(0, 0, 0, 0.06)" : "rgba(0, 0, 0, 0)", opacity: "1", transform: "none", borderBottomWidth: "0px" }
        : real(n, pseudo),
    );
    const rest = snapshot(0) as string[][];
    hovered = true;
    const hover = snapshot(0) as string[][];
    expect([...cueDiff(rest, hover)]).toEqual(["layer"]);
    // a control with a cue of its own is judged by that cue alone: the row's layer behind it is no second one
    const own = (hovered: boolean) => [[hovered ? "rgb(1, 1, 1) none" : "rgba(0, 0, 0, 0) none", "/", "c", "none", "none", "-", "none"], ...(hovered ? hover : rest).slice(1)];
    expect([...cueDiff(own(false), own(true))]).toEqual(["fill"]);
  });
});
