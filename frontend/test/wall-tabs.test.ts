// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import type { AfWallTabs } from "../src/views/wall/wall-tabs";
import "../src/views/wall/wall-tabs";

const tabs = [
  { id: "living", label: "Wohnzimmer", count: 3 },
  { id: "hall", label: "Flur", count: 1 },
  { id: "office", label: "Büro" },
];

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      disconnect(): void {}
    },
  );
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

async function mount(value: string, withAdd = false): Promise<{ el: AfWallTabs; nav: AfSegmentedNav }> {
  const el = document.createElement("af-wall-tabs") as AfWallTabs;
  el.tabs = tabs;
  el.value = value;
  el.label = "Orte";
  if (withAdd) el.innerHTML = '<button class="add-place">+</button>';
  document.body.append(el);
  await el.updateComplete;
  const nav = el.shadowRoot!.querySelector("af-segmented-nav") as AfSegmentedNav;
  await nav.updateComplete;
  return { el, nav };
}

describe("wall tabs on the shared tab register", () => {
  it("hands the places to af-segmented-nav in tabs mode and marks the current one", async () => {
    const { nav } = await mount("hall");
    expect(nav.mode).toBe("tabs");
    expect(nav.getAttribute("label")).toBe("Orte");
    const tabEls = [...nav.shadowRoot!.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabEls.map((t) => t.querySelector(".label")?.textContent)).toEqual(["Wohnzimmer", "Flur", "Büro"]);
    expect(tabEls.map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true", "false"]);
  });

  it("emits af-change with the id for another place only, by click and by arrow keys", async () => {
    const { el, nav } = await mount("living");
    const seen: string[] = [];
    el.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string>).detail));
    const buttons = nav.shadowRoot!.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[0]!.click();
    buttons[1]!.click();
    buttons[0]!.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    expect(seen).toEqual(["hall", "office"]);
  });

  it("keeps slotted content after the last tab (the add-place button)", async () => {
    const { el } = await mount("living", true);
    expect(el.querySelector(".add-place")).not.toBeNull();
    expect(el.shadowRoot!.querySelector("af-segmented-nav slot")).not.toBeNull();
  });

  it("draws the rule and the chevrons from the register, not a copy of them", async () => {
    const { el, nav } = await mount("living");
    expect(el.shadowRoot!.querySelector(".rule, .scroller, .chev")).toBeNull();
    expect(nav.shadowRoot!.querySelector(".rule")).not.toBeNull();
    expect(nav.shadowRoot!.querySelector(".chev.fwd")).not.toBeNull();
  });

  it("fades the pressed tab with the press opacity token instead of scaling it", async () => {
    const { AfSegmentedNav: Nav } = await import("../src/components/af-segmented-nav");
    const css = ([] as unknown[])
      .concat(Nav.styles)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("");
    const rule = /button:active:not\(\[aria-selected="true"\]\)\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("opacity: var(--af-press-opacity)");
    expect(rule).not.toContain("transform");
  });
});
