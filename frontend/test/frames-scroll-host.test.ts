// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { scrollHost } from "../src/views/frames/ui";

describe("frames scroll host", () => {
  it("finds the router outlet's layer above a view and through a shadow root", () => {
    const outlet = document.createElement("div");
    const root = outlet.attachShadow({ mode: "open" });
    const layer = document.createElement("section");
    layer.className = "layer";
    layer.dataset.key = "frames";
    const view = document.createElement("div");
    const inner = document.createElement("div");
    view.attachShadow({ mode: "open" }).append(inner);
    layer.append(view);
    root.append(layer);
    document.body.append(outlet);
    expect(scrollHost(view)).toBe(layer);
    expect(scrollHost(inner)).toBe(layer);
    outlet.remove();
  });

  it("falls back to the shell's main outside the outlet", () => {
    const main = document.createElement("main");
    const view = document.createElement("div");
    main.append(view);
    document.body.append(main);
    expect(scrollHost(view)).toBe(main);
    main.remove();
  });
});
