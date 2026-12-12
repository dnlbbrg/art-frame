// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { RouteId } from "../src/nav";
import "../src/components/af-toolbar";

describe("toolbar: the marked section", () => {
  // every route the toolbar shows on: the sections mark themselves, the first run marks the wall
  it.each([
    ["wall", "wall"],
    ["frames", "frames"],
    ["library", "library"],
    ["schedules", "schedules"],
    ["activity", "activity"],
    ["onboarding", "wall"],
    ["settings", ""],
    ["kit", ""],
  ] as [RouteId, string][])("%s marks %s", async (current, item) => {
    const bar = document.createElement("af-toolbar");
    bar.current = current;
    document.body.append(bar);
    await bar.updateComplete;
    const nav = bar.shadowRoot?.querySelector("af-segmented-nav");
    expect(nav?.getAttribute("current")).toBe(item);
    bar.remove();
  });
});

describe("toolbar: page actions on a phone", () => {
  const css = (): string =>
    [customElements.get("af-toolbar") as unknown as { styles: unknown }]
      .map((c) => c.styles)
      .flat(Infinity)
      .map((x) => (x as { cssText: string }).cssText)
      .join("\n");

  it("draws no box around the narrow page actions, so a change of their count moves no box (layout shift 0)", () => {
    expect(css()).toMatch(/:host\(\[size="narrow"\]\)\s*\.actions\s*\{\s*display:\s*contents;?\s*\}/);
  });

  it("keeps the wide actions in their flex row", () => {
    expect(css()).toMatch(/(^|\n)\s*\.actions\s*\{[^}]*display:\s*flex/);
  });

  it.each(["narrow", "medium", "wide"])("%s renders the settings button last in the actions", async (size) => {
    const bar = document.createElement("af-toolbar");
    bar.setAttribute("size", size);
    document.body.append(bar);
    await bar.updateComplete;
    const actions = bar.shadowRoot!.querySelector(".actions")!;
    expect(actions.lastElementChild?.classList.contains("settings")).toBe(true);
    bar.remove();
  });
});
