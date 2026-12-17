// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import "../src/components/af-segmented-nav";

const source = (path: string) => readFileSync(resolve(process.cwd(), "src", path), "utf8");

describe("focus reach", () => {
  it("takes a scroll arrow out of the Tab order while it is not shown", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.label = "Wände";
    nav.items = ["a", "b"].map((id) => ({ id, label: id, href: `/${id}`, icon: id }));
    document.body.append(nav);
    await nav.updateComplete;
    const arrows = [...nav.shadowRoot!.querySelectorAll("af-icon-button.chev")];
    expect(arrows).toHaveLength(2);
    for (const arrow of arrows) {
      expect(arrow.classList.contains("on")).toBe(false);
      expect(arrow.hasAttribute("inert"), "a hidden arrow is a focusable control nobody can see").toBe(true);
    }
    nav.remove();
  });

  it("keeps the wall tray's hidden scroll arrows and its tile fade out of the way of Tab", () => {
    const picker = source("views/wall/wall-picker.ts") + source("views/wall/wall-picker-strip-styles.ts") + source("views/wall/scroll-arrow.ts");
    expect(picker).toMatch(/scrollArrow\("back", e\.start/);
    expect(picker).toMatch(/scrollArrow\("fwd", e\.end/);
    expect(picker).toMatch(/\?inert=\$\{off\}/);
    expect(picker).toMatch(/scroll-padding-inline: var\(--af-fade-edge\)/);
  });

  it("lets a page tell the focus ring how much of the scroll area its pinned bar covers", () => {
    expect(source("styles/base.ts")).toMatch(/scroll-margin-block: var\(--af-scroll-clear-top, 0px\) var\(--af-scroll-clear-bottom, 0px\)/);
    expect(source("views/library/library-view-styles.ts")).toMatch(/--af-scroll-clear-top:/);
    expect(source("views/frames/frame-control-styles.ts")).toMatch(/--af-scroll-clear-bottom:/);
  });

  it("draws a row's focus ring inside the boxes that clip it", () => {
    for (const file of ["views/schedules/editor-form-styles.ts", "views/schedules/editor-styles.ts"]) {
      expect(source(file), file).toMatch(/--af-focus-offset: calc\(-1 \* var\(--af-rule-w\)\);\s*--af-focus-ring: none;/);
    }
  });
});
