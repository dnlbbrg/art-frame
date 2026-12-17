// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import "../src/views/frames/activity-view";

const NOW = Date.UTC(2026, 11, 10, 12);

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});

// the period filter counts back from the clock, the fixture is fixed
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }));

afterEach(() => {
  vi.useRealTimers();
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

const settle = async (el: { updateComplete: Promise<unknown> }, rounds = 6): Promise<void> => {
  for (let i = 0; i < rounds; i += 1) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};
const q = <T extends Element = HTMLElement>(el: Element, sel: string): T | null => el.shadowRoot?.querySelector<T>(sel) ?? null;
const qa = <T extends Element = HTMLElement>(el: Element, sel: string): T[] => [...(el.shadowRoot?.querySelectorAll<T>(sel) ?? [])];
const attr = (el: Element | null, name: string): string | null => el?.getAttribute(name) ?? null;

async function mount(fixture: string) {
  const store = new Store({ now: () => NOW });
  await store.start(createMockTransport({ delayScale: 0, fixture, now: () => NOW }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-activity") as LitElement & { route?: unknown };
  view.route = parseRoute("/activity");
  host.append(view);
  document.body.append(host);
  await settle(view);
  const navigated: string[] = [];
  view.addEventListener("af-navigate", (e) => navigated.push((e as CustomEvent<string>).detail));
  return { view, store, navigated };
}

/** Choose an option of a filter select the way a click on it reports. */
async function choose(view: LitElement, label: string, option: string): Promise<void> {
  const register = qa(view, "af-filter-select").find((r) => r.getAttribute("label") === label)!;
  register.dispatchEvent(new CustomEvent("af-change", { detail: option, bubbles: true, composed: true }));
  await settle(view);
}

describe("empty-states-activity", () => {
  it("G1: nothing was ever sent: one stacked page empty state, the frames as its object, the send action its primary", async () => {
    const { view, store, navigated } = await mount("activityNone");
    const frames = store.state.frames;
    expect(frames.length).toBeGreaterThan(1);
    // the shared empty state, never a hand-built statement with its own type and spacing
    const empty = q(view, "af-empty")!;
    expect(empty).not.toBeNull();
    expect(q(view, ".first, section.now")).toBeNull();
    expect(empty.hasAttribute("stack")).toBe(true);
    expect(attr(empty, "headline")).toBe("Noch keine Aufträge");
    expect(attr(empty, "text")).toBe("Hier steht jedes Bild, das an einen Rahmen geht: wann, wohin und ob es angekommen ist.");
    expect(qa(view, "af-filter-register")).toHaveLength(0);
    const button = empty.querySelector<HTMLElement>(":scope > af-button")!;
    expect(button.textContent?.trim()).toBe("Erstes Bild senden");
    expect(attr(button, "variant")).toBe("primary");
    button.click();
    expect(navigated).toEqual(["/frames"]);
    // the frames start on one line over equal stages, so the names share a baseline whatever the title lines below
    const css = (customElements.get("af-view-activity") as unknown as { styles: Array<{ cssText: string }> }).styles.map((x) => x.cssText).join("\n");
    expect(css).toMatch(/\.showing \{[^}]*align-items: flex-start/);
    expect(empty.querySelector("[slot=after]")?.textContent).toBe("Hier siehst du die Bilder, die SwitchBot zuletzt gemeldet hat. Noch keines kam über Art Frame Studio.");
    const list = empty.querySelector("ul[slot=object].showing")!;
    expect(attr(list, "aria-label")).toBe(`Deine ${frames.length} Rahmen zeigen gerade`);
    const drawn = [...list.querySelectorAll("af-frame")];
    expect(drawn).toHaveLength(frames.length);
    frames.forEach((f, i) => {
      expect(attr(drawn[i]!, "src")).toBe(f.current_url ?? "");
      expect(attr(drawn[i]!, "state")).toBe(f.status?.online === false ? "offline" : f.current_url ? "idle" : "empty");
      const item = list.querySelectorAll("li")[i]!;
      expect(item.querySelector(".name")?.textContent).toBe(f.info.name);
      if (f.current_title) expect(item.querySelector(".title")?.textContent).toBe(f.current_title);
    });
    expect(drawn.some((d) => attr(d, "state") === "offline")).toBe(true);
    // the page fills the content area, so the statement has room to sit in the free area; the examples close it
    expect(q(view, ".wrap")?.classList.contains("empty")).toBe(true);
    expect(q(view, ".wrap > af-disclosure.auto")).not.toBeNull();
    setLanguage("en", "24");
    view.requestUpdate();
    await settle(view);
    expect(attr(q(view, "af-empty"), "headline")).toBe("No jobs yet");
    expect(attr(q(view, "ul.showing"), "aria-label")).toBe(`Your ${frames.length} frames show right now`);
  });

  it("G1: without admin rights the frames show and there is no send action", async () => {
    const { view } = await mount("activityNoneNonAdmin");
    expect(qa(view, ".showing af-frame").length).toBeGreaterThan(0);
    expect(q(view, "af-empty af-button")).toBeNull();
  });

  it("G1: no frames at all: the same page empty state, its one action primary, centred in the free area", async () => {
    const { view, navigated } = await mount("activityNoFrames");
    const empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Noch keine Aufträge");
    expect(empty.querySelector("[slot=object]")).toBeNull();
    const button = empty.querySelector<HTMLElement>("af-button")!;
    expect(attr(button, "variant")).toBe("primary");
    button.click();
    expect(navigated).toEqual(["/frames"]);
    expect(q(view, ".wrap")?.classList.contains("empty")).toBe(true);
  });

  it("fills the content area: the page a column at --_fill, the empty wrap a flex column whose empty state grows", () => {
    const css = (customElements.get("af-view-activity") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
    expect(css).toMatch(/\.page\s*{[^}]*min-height:\s*var\(--_fill/);
    expect(css).toMatch(/\.wrap\.empty\s*{[^}]*flex-direction:\s*column/);
    expect(css).toMatch(/\.wrap\.empty > af-empty\s*{[^}]*flex:\s*1/);
    expect(css).not.toMatch(/\.first\b/);
  });

  it("G2: filter failed without a hit: good news with the real count of the period", async () => {
    const { view, store } = await mount("activityAllArrived");
    const count = store.state.deliveries.filter((d) => Date.parse(d.created_at) >= NOW - 7 * 24 * 3600 * 1000).length;
    expect(count).toBeGreaterThan(0);
    await choose(view, "Ergebnis", "failed");
    const empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Kein Auftrag ist fehlgeschlagen");
    expect(attr(empty, "text")).toBe(`Alle ${count} Aufträge der letzten 7 Tage kamen an.`);
    const button = empty.querySelector("af-button")!;
    expect(button.textContent?.trim()).toBe("Filter zurücksetzen");
    expect(attr(button, "variant")).toBe("secondary");
    expect(empty.querySelector("[slot=object]")).toBeNull();
    setLanguage("en", "24");
    view.requestUpdate();
    await settle(view);
    expect(attr(q(view, "af-empty"), "headline")).toBe("No job failed");
    expect(attr(q(view, "af-empty"), "text")).toBe(`All ${count} jobs of the last 7 days arrived.`);
  });

  it("G2: a cancelled, active or unconfirmed job of the period withdraws the claim that all arrived", async () => {
    for (const phase of ["cancelled", "uploading", "unconfirmed"] as const) {
      const { view, store } = await mount("activityAllArrived");
      const sample = store.state.deliveries.find((d) => Date.parse(d.created_at) >= NOW - 7 * 24 * 3600 * 1000)!;
      store.applyDelivery({ ...sample, id: `extra-${phase}`, phase, created_at: new Date(NOW - 3600 * 1000).toISOString() });
      await choose(view, "Ergebnis", "failed");
      const empty = q(view, "af-empty")!;
      expect(attr(empty, "headline"), phase).toBe("Keine Aufträge für diese Filter");
      expect(attr(empty, "text"), phase).toBe("");
      document.body.innerHTML = "";
    }
  });

  it("the toolbar's reset link clears every filter and hands the focus to the search", async () => {
    const { view } = await mount("activityQuietFrame");
    await choose(view, "Rahmen", "AA0000000002");
    const link = q(view, ".toolbar af-button.reset")!;
    expect(link.textContent?.trim()).toBe("Filter zurücksetzen");
    link.click();
    await settle(view);
    expect(q(view, ".toolbar af-button.reset")).toBeNull();
    expect(qa<HTMLElement & { value: string }>(view, "af-filter-select").every((r) => r.value === "all")).toBe(true);
    const search = q(view, "af-field.search")!;
    expect(view.shadowRoot!.activeElement).toBe(search);
  });

  it("G3: a frame filter without a hit names the frame, shows its last image and resets", async () => {
    const { view, store } = await mount("activityQuietFrame");
    const id = "AA0000000002";
    expect(store.frame(id)?.current_url).toBeTruthy();
    await choose(view, "Rahmen", id);
    const empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Keine Aufträge für diese Filter");
    expect(attr(empty, "text")).toBe(`An ${store.frameName(id)} ging in den letzten 7 Tagen kein Bild.`);
    const frame = empty.querySelector("af-frame[slot=object]")!;
    expect(attr(frame, "src")).toBe(store.frame(id)!.current_url);
    const button = empty.querySelector("af-button")!;
    expect(button.textContent?.trim()).toBe("Filter zurücksetzen");
    expect(attr(button, "variant")).toBe("secondary");
    button.click();
    await settle(view);
    expect(q(view, "af-empty")).toBeNull();
    expect(qa(view, "af-activity-row").length).toBeGreaterThan(0);
    expect(qa<HTMLElement & { value: string }>(view, "af-filter-select").find((r) => r.getAttribute("label") === "Rahmen")!.value).toBe("all");
    setLanguage("en", "24");
    view.requestUpdate();
    await settle(view);
    await choose(view, "Frame", id);
    expect(attr(q(view, "af-empty"), "headline")).toBe("No jobs for these filters");
  });

  it("G3: frame filter plus a result filter keeps the frame statement, frame all has no text and no object", async () => {
    const { view, store } = await mount("activityQuietFrame");
    const id = "AA0000000002";
    await choose(view, "Rahmen", id);
    await choose(view, "Ergebnis", "failed");
    let empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Keine Aufträge für diese Filter");
    expect(attr(empty, "text")).toMatch(new RegExp(`^An ${store.frameName(id)} ging in den letzten 7\\sTagen kein Bild\\.$`));
    expect(empty.querySelector("af-frame[slot=object]")).not.toBeNull();
    await choose(view, "Rahmen", "all");
    await choose(view, "Ergebnis", "all");
    q<HTMLInputElement>(view, "af-field.search")!.dispatchEvent(new CustomEvent("af-input", { detail: "zzzz-no-such-title", bubbles: true, composed: true }));
    await settle(view);
    empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Keine Aufträge für diese Filter");
    expect(attr(empty, "text")).toBe("");
    expect(empty.querySelector("[slot=object]")).toBeNull();
  });

  it("G3: a frame with jobs in the period never claims that no image went to it", async () => {
    const { view, store } = await mount("activityAllArrived");
    const week = store.state.deliveries.filter((d) => Date.parse(d.created_at) >= NOW - 7 * 24 * 3600 * 1000);
    const id = week[0]!.device_id;
    await choose(view, "Rahmen", id);
    q<HTMLInputElement>(view, "af-field.search")!.dispatchEvent(new CustomEvent("af-input", { detail: "zzzz-no-such-title", bubbles: true, composed: true }));
    await settle(view);
    const empty = q(view, "af-empty")!;
    expect(attr(empty, "headline")).toBe("Keine Aufträge für diese Filter");
    expect(attr(empty, "text")).toBe("");
  });
});
