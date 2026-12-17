// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import type { FixtureName } from "../src/data/fixtures";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { areaChoices } from "../src/data/house";
import type { AfViewWall } from "../src/views/wall/wall-view";
import { AfSegmentedNav } from "../src/components/af-segmented-nav";

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(async () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
  await import("../src/views/wall/wall-view");
  setLanguage("de", "24");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

async function openDialog(fixture: FixtureName): Promise<{ view: AfViewWall; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await view.updateComplete;
  await (view as unknown as { openNewPlace: () => Promise<void> }).openNewPlace();
  await view.updateComplete;
  return { view, store };
}

const rows = (view: AfViewWall): HTMLElement[] => [...view.shadowRoot!.querySelectorAll<HTMLElement>(".areas af-button")];

describe("new place dialog", () => {
  it("offers the Home Assistant rooms no place is named after, with the floors as group labels", async () => {
    const { view } = await openDialog("housetidy");
    expect(rows(view).map((r) => r.textContent?.trim())).toEqual(["Arbeitszimmer", "Keller"]);
    expect([...view.shadowRoot!.querySelectorAll(".areas-group .floor")].map((f) => f.textContent)).toEqual(["Obergeschoss", "Weitere Räume"]);
    // each room is a toggle button under an instruction, so it reads as something to tap (QA wall: rooms looked like plain text)
    expect(view.shadowRoot!.querySelector('.areas-group[role="group"]')?.getAttribute("aria-labelledby")).toBe("areas-label");
    expect(view.shadowRoot!.querySelector("#areas-label")?.textContent).toBe("Oder einen Raum aus Home Assistant übernehmen");
    expect(rows(view).every((r) => r.hasAttribute("toggle") || (r as unknown as { toggle: boolean }).toggle)).toBe(true);
  });

  it("fills the name field when a room is chosen and marks it", async () => {
    const { view } = await openDialog("housetidy");
    rows(view)[1]!.click();
    await view.updateComplete;
    expect((view as unknown as { nameDraft: string }).nameDraft).toBe("Keller");
    expect(rows(view).map((r) => r.hasAttribute("pressed"))).toEqual([false, true]);
    expect(rows(view).map((r) => r.getAttribute("icon"))).toEqual(["plus-small", "check"]);
  });

  it("shows no list when Home Assistant has no rooms", async () => {
    const { view } = await openDialog("housenone");
    expect(view.shadowRoot!.querySelector(".areas-group")).toBeNull();
    expect(view.shadowRoot!.querySelector(".new-place af-field")).not.toBeNull();
  });

  it("labels the wall photo grid and exposes it as a radiogroup with aria-checked", async () => {
    const { view } = await openDialog("housetidy");
    expect(view.shadowRoot!.querySelector(".new-place .group-label")?.textContent).toBe("Wandfoto");
    expect(view.shadowRoot!.querySelector(".new-place #photo-hint")?.textContent).toBe("So sieht die Wand im Hintergrund aus. Deine Rahmen hängst du danach darauf.");
    const grid = view.shadowRoot!.querySelector(".new-place af-wall-backgrounds") as HTMLElement & { updateComplete: Promise<boolean> };
    await grid.updateComplete;
    expect(grid.shadowRoot!.querySelector('[role="radiogroup"]')).not.toBeNull();
    const thumbs = [...grid.shadowRoot!.querySelectorAll("af-thumb[radio]")] as (HTMLElement & { updateComplete: Promise<boolean> })[];
    await Promise.all(thumbs.map((t) => t.updateComplete));
    expect(thumbs.map((t) => t.getAttribute("aria-checked")).sort()).toEqual(["false", "false", "false", "false", "true"]);
    // the fifth choice is "Ohne Foto", the plain wall
    expect(thumbs.at(-1)!.getAttribute("label")).toBe("Ohne Foto");
    // the admin also finds the upload tile here, after the walls and outside the radio choice
    expect(grid.shadowRoot!.querySelector("af-thumb.add:not([radio])")).not.toBeNull();
    expect(thumbs.every((t) => t.hasAttribute("selectable"))).toBe(true);
    expect(thumbs.find((t) => t.hasAttribute("selected"))!.shadowRoot!.querySelector(".check")).not.toBeNull();
  });
});

describe("areaChoices", () => {
  it("drops used names case insensitively and keeps HA's order", () => {
    const home = {
      floors: [{ floor_id: "f", name: "F", icon: null, level: 0 }],
      areas: [
        { area_id: "a", name: "Büro", icon: null, picture: null, floor_id: "f" },
        { area_id: "b", name: "Küche", icon: null, picture: null, floor_id: null },
      ],
      labels: [],
    };
    const places = [{ name: " büro " }] as never;
    expect(areaChoices(home, places).map((g) => g.areas.map((a) => a.name))).toEqual([["Küche"]]);
  });
});

describe("tab row scroller", () => {
  it("keeps one more step of padding at the end than the clip needs, so the last item's focus ring is not cut", () => {
    const css = ([] as unknown[])
      .concat(AfSegmentedNav.styles)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join("");
    expect(css).toMatch(/padding-inline:\s*var\(--af-space-2\)\s+var\(--af-space-4\)/);
    expect(css).toMatch(/clip-path:\s*inset\(0 0 0 calc\(-1 \* var\(--af-space-2\)\)\)/);
  });
});
