// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import "../src/components/af-segmented-nav";

/** The page navigation measures in the next frame (IndicatorController inFrame). */
const frame = () => new Promise<void>((ok) => requestAnimationFrame(() => ok()));
const items = ["wall", "schedules", "activity"].map((id) => ({ id, label: id, href: `/${id}`, icon: id }));

afterEach(() => vi.restoreAllMocks());

describe("section navigation rule", () => {
  it("moves to the new tab after a route without a tab and never keeps an old slide painted", async () => {
    // Every tab sits at a distinct x so each placement has its own transform.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const id = this.closest?.("a")?.getAttribute("href")?.slice(1) ?? "";
      const left = { wall: 10, schedules: 110, activity: 210 }[id] ?? 0;
      return { left, width: 60, top: 0, height: 20, right: left + 60, bottom: 20, x: left, y: 0, toJSON: () => ({}) } as DOMRect;
    });
    const fills: (FillMode | undefined)[] = [];
    const cancelled: number[] = [];
    let live: { cancel: () => void }[] = [];
    HTMLElement.prototype.animate = function (_k: unknown, o?: KeyframeAnimationOptions) {
      fills.push(o?.fill);
      const anim = { finished: Promise.resolve(), cancel: () => cancelled.push(1) };
      live.push(anim);
      return anim as unknown as Animation;
    } as typeof HTMLElement.prototype.animate;
    HTMLElement.prototype.getAnimations = function () {
      const out = live;
      live = [];
      return out as unknown as Animation[];
    };

    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.items = items;
    nav.current = "wall";
    document.body.append(nav);
    await nav.updateComplete;
    const rule = nav.shadowRoot!.querySelector<HTMLElement>(".rule")!;
    await frame();
    nav.current = "schedules";
    await nav.updateComplete;
    await frame();
    expect(rule.style.transform).toContain("translateX(110px)");
    nav.current = ""; // Settings has no tab
    await nav.updateComplete;
    await frame();
    expect(rule.style.opacity).toBe("0");
    nav.current = "activity";
    await nav.updateComplete;
    await frame();
    expect(rule.style.transform).toContain("translateX(210px)");
    expect(rule.style.opacity).toBe("1");
    expect(fills.every((f) => f === "none")).toBe(true);
    expect(cancelled.length).toBeGreaterThan(0);
    nav.remove();
  });
});

describe("section navigation tabs mode", () => {
  it("renders role tab buttons with a count and fires af-change instead of navigating", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.items = [{ id: "a", label: "Büro", href: "", count: 3 }, { id: "b", label: "Flur", href: "" }];
    nav.value = "a";
    const seen: string[] = [];
    const navigated: unknown[] = [];
    nav.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string>).detail));
    nav.addEventListener("af-navigate", (e) => navigated.push(e));
    document.body.append(nav);
    await nav.updateComplete;
    const tabs = [...nav.shadowRoot!.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(nav.shadowRoot!.querySelector("nav")!.getAttribute("role")).toBe("tablist");
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false"]);
    expect(tabs[0]!.querySelector(".count")!.textContent).toBe("3");
    expect(tabs[1]!.querySelector(".count")).toBeNull();
    tabs[1]!.click();
    expect(seen).toEqual(["b"]);
    expect(navigated).toEqual([]);
    nav.remove();
  });
});

describe("section navigation states", () => {
  it("marks the current link with aria-current, paints no background on it and rests in --af-rest", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.items = items;
    nav.current = "schedules";
    document.body.append(nav);
    await nav.updateComplete;
    const links = [...nav.shadowRoot!.querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(["false", "page", "false"]);
    const css = ([(nav.constructor as typeof AfSegmentedNav).styles] as unknown[]).flat(Infinity).map((s) => (s as { cssText?: string }).cssText ?? "").join(" ").replace(/\s+/g, " ");
    expect(css).toMatch(/a, button \{[^}]*color: var\(--af-rest\)/);
    expect(css).toMatch(/a\[aria-current="page"\], button\[aria-selected="true"\] \{ color: var\(--af-text\); font: var\(--af-type-ui-strong\); \}/);
    // no state paints a background behind a link or its label
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (/^\s*(a|button)\b|\.label/.test(m[1]!) && !/\.rule|::after/.test(m[1]!)) expect(m[2], m[1]).not.toMatch(/background(-color)?:(?!\s*transparent)/);
    }
    // the travelling rule reads the level token, which is the place mark
    expect(css).toMatch(/--af-mark-level: var\(--af-place-mark\)/);
    nav.remove();
  });
});

describe("tabs mode as the place tabs", () => {
  async function tabs(value: string): Promise<AfSegmentedNav> {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.items = ["a", "b", "c"].map((id) => ({ id, label: id.toUpperCase(), href: "", count: id === "a" ? 1200 : undefined }));
    nav.value = value;
    document.body.append(nav);
    await nav.updateComplete;
    return nav;
  }
  const tabButtons = (nav: AfSegmentedNav): HTMLElement[] => [...nav.shadowRoot!.querySelectorAll<HTMLElement>('[role="tab"]')];

  it("has one tab stop and moves and chooses with Left, Right, Home and End, wrapping", async () => {
    const nav = await tabs("b");
    expect(tabButtons(nav).map((b) => b.getAttribute("tabindex"))).toEqual(["-1", "0", "-1"]);
    const chosen: string[] = [];
    nav.addEventListener("af-change", (e) => chosen.push((e as CustomEvent<string>).detail));
    for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) tabButtons(nav)[1]!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    tabButtons(nav)[2]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    tabButtons(nav)[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    expect(chosen).toEqual(["c", "a", "a", "c", "a"]);
    nav.remove();
  });

  it("takes the first tab as the stop while nothing is chosen, and formats the count", async () => {
    const nav = await tabs("");
    expect(tabButtons(nav).map((b) => b.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    expect(tabButtons(nav)[0]!.querySelector(".count")!.textContent).toMatch(/^1[.,\u00a0\u00a0]?200$/);
    nav.remove();
  });

  it("offers a chevron to each side that has more to reveal and a slot that follows the last tab", async () => {
    const nav = await tabs("a");
    const chev = (c: string): HTMLElement => nav.shadowRoot!.querySelector<HTMLElement>(`.chev.${c}`)!;
    expect(nav.shadowRoot!.querySelector('.trailing slot')).not.toBeNull();
    const scroller = nav.shadowRoot!.querySelector("nav")!;
    Object.defineProperty(scroller, "clientWidth", { value: 100, configurable: true });
    Object.defineProperty(scroller, "scrollWidth", { value: 300, configurable: true });
    scroller.dispatchEvent(new Event("scroll"));
    await nav.updateComplete;
    expect(chev("fwd").classList.contains("on")).toBe(true);
    expect(chev("back").classList.contains("on")).toBe(false);
    scroller.scrollLeft = 200;
    scroller.dispatchEvent(new Event("scroll"));
    await nav.updateComplete;
    expect(chev("fwd").classList.contains("on")).toBe(false);
    expect(chev("back").classList.contains("on")).toBe(true);
    nav.remove();
  });
});

describe("steps mode as the chapter register", () => {
  it("numbers the steps, ticks a finished one, marks the current with aria-current=step and fires af-change", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "steps";
    nav.doneLabel = "erledigt";
    nav.items = [
      { id: "a", label: "Bild", href: "", done: true },
      { id: "b", label: "Rahmen", href: "" },
      { id: "c", label: "Diashow", href: "" },
    ];
    nav.value = "b";
    const seen: string[] = [];
    nav.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string>).detail));
    document.body.append(nav);
    await nav.updateComplete;
    const steps = [...nav.shadowRoot!.querySelectorAll("button")];
    expect(steps.map((b) => b.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(steps.map((b) => b.querySelector(".num")!.textContent!.trim())).toEqual(["", "2", "3"]);
    expect(steps[0]!.querySelector(".num af-icon")!.getAttribute("name")).toBe("check");
    expect(steps[0]!.querySelector(".sr-only")!.textContent).toBe(", erledigt");
    expect(nav.shadowRoot!.querySelectorAll('[role="tab"], a, .rule')).toHaveLength(0);
    steps[2]!.click();
    expect(seen).toEqual(["c"]);
    nav.remove();
  });
});

describe("tabs mode: the changed dot and the item tip", () => {
  async function mountTabs(value: string): Promise<AfSegmentedNav> {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.setAttribute("changed-label", "geändert");
    nav.items = [
      { id: "a", label: "Zuschnitt", href: "", changed: true, tip: "Zuschnitt (C)" },
      { id: "b", label: "Licht", href: "", changed: true },
      { id: "c", label: "Rahmung", href: "" },
    ];
    nav.value = value;
    document.body.append(nav);
    await nav.updateComplete;
    return nav;
  }
  const tabsOf = (nav: AfSegmentedNav) => [...nav.shadowRoot!.querySelectorAll<HTMLElement>('[role="tab"]')];

  it("draws a dot on a changed tab that is not open, hidden from a screen reader", async () => {
    const tabs = tabsOf(await mountTabs("a"));
    expect(tabs.map((t) => t.querySelector(".dot") !== null)).toEqual([false, true, false]);
    expect(tabs[1]!.querySelector(".dot")!.getAttribute("aria-hidden")).toBe("true");
    document.body.replaceChildren();
  });

  it("moves the dot when another tab opens: the open tab never shows it", async () => {
    const nav = await mountTabs("a");
    nav.value = "b";
    await nav.updateComplete;
    expect(tabsOf(nav).map((t) => t.querySelector(".dot") !== null)).toEqual([true, false, false]);
    document.body.replaceChildren();
  });

  it("says changed to a screen reader on every changed tab, the open one too", async () => {
    const tabs = tabsOf(await mountTabs("a"));
    expect(tabs.map((t) => t.querySelector(".sr-only")?.textContent ?? null)).toEqual([", geändert", ", geändert", null]);
    document.body.replaceChildren();
  });

  it("gives the tab its tip as data-tip", async () => {
    const tabs = tabsOf(await mountTabs("a"));
    expect(tabs[0]!.dataset.tip).toBe("Zuschnitt (C)");
    expect(tabs[1]!.hasAttribute("data-tip")).toBe(false);
    document.body.replaceChildren();
  });
});

describe("the shared nav renders as before for every other user", () => {
  it("shows no dot, no screen reader word and no tip without changed or tip, and justifies to the start", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.items = [{ id: "a", label: "Eins", href: "" }, { id: "b", label: "Zwei", href: "" }];
    nav.value = "a";
    document.body.append(nav);
    await nav.updateComplete;
    const root = nav.shadowRoot!;
    expect(root.querySelector(".dot, .sr-only")).toBeNull();
    expect(root.querySelector("[data-tip]")).toBeNull();
    const css = ((nav.constructor as unknown as { styles: unknown }).styles as unknown[]).flat(Infinity).map((x) => (x as { cssText?: string }).cssText ?? "").join(" ");
    expect(css).toContain("justify-content: var(--af-nav-justify, flex-start)");
    document.body.replaceChildren();
  });
});
