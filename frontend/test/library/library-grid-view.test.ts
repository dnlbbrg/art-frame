// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { render, type TemplateResult } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { FIXTURE_NAMES } from "../../src/data/fixtures";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { formatOf, trueAspect } from "../../src/views/library/logic";
import "../../src/views/library/strings";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean>; selected: ReadonlySet<string> };

async function settle(view: View): Promise<void> {
  for (let i = 0; i < 12; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount(fixture: string, size: PanelSize = "wide") {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute("/library");
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view };
}

const root = (v: View): ShadowRoot => v.shadowRoot!;
const menuLabels = (v: View, label: string): string[] => (root(v).querySelector(`af-menu[label="${label}"]`) as unknown as { items: { label: string }[] }).items.map((i) => i.label);

describe("library grid fixtures", () => {
  it("registers the mixed, landscape and panorama fixtures", () => {
    for (const name of ["libMixed", "libLandscape", "libPano"]) expect(FIXTURE_NAMES).toContain(name);
  });

  it("mixed has every format, landscape has only landscape, panorama has panoramas", async () => {
    const formats = async (fixture: string): Promise<Set<string>> => {
      const { store } = await mount(fixture);
      return new Set(
        Object.values(store.state.libraries)
          .flatMap((c) => c.images)
          .map((i) => formatOf(trueAspect(i))),
      );
    };
    expect([...(await formats("libMixed"))].sort()).toEqual(["landscape", "pano", "portrait", "square"]);
    expect([...(await formats("libLandscape"))]).toEqual(["landscape"]);
    expect((await formats("libPano")).has("pano")).toBe(true);
  });
});

describe("format filter and selection on a mixed library", () => {
  it("offers all formats with their counts and filters the grid to one", async () => {
    const { view } = await mount("libMixed");
    const labels = menuLabels(view, "Format");
    expect(labels[0]).toMatch(/^Alle Formate \(\d+\)$/);
    expect(labels.slice(1).map((l) => l.replace(/ \(\d+\)$/, ""))).toEqual(["Hochformat", "Querformat", "Quadratisch", "Panorama"]);
    const grid = () => root(view).querySelector("lib-grid") as unknown as { items: unknown[] };
    const all = grid().items.length;
    (root(view).querySelector('af-menu[label="Format"]') as HTMLElement).dispatchEvent(new CustomEvent("af-select", { detail: { id: "format:landscape" } }));
    await settle(view);
    const shown = grid().items.length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(all);
    const fact = root(view).querySelector("af-page-header")!.getAttribute("fact")!;
    expect(fact).toMatch(/Bilder? im Querformat$/);
  });

  it("selects what is shown with Alle auswählen, and the bar names the mix", async () => {
    const { view } = await mount("libMixed");
    (root(view).querySelector('af-menu[label="Format"]') as HTMLElement).dispatchEvent(new CustomEvent("af-select", { detail: { id: "format:landscape" } }));
    await settle(view);
    const toolbarButtons = [...root(view).querySelectorAll<HTMLElement>("af-button")];
    toolbarButtons.find((b) => b.textContent?.trim() === "Auswählen")!.click();
    await settle(view);
    root(view).querySelector<HTMLElement>('af-button[data-action="select-all"]')!.click();
    await settle(view);
    const shown = (root(view).querySelector("lib-grid") as unknown as { items: unknown[] }).items.length;
    expect(view.selected.size).toBe(shown);
    expect(root(view).querySelector(".selbar .n small")!.textContent).toMatch(/^\d+ quer$/);
  });

  it("builds the selection bar from inverse af-buttons, send as the white primary", async () => {
    const { view } = await mount("libMixed");
    view.selected = new Set(["img-0001", "img-0002"]);
    await settle(view);
    const send = root(view).querySelector<HTMLElement>('.selbar af-button[data-action="send"]')!;
    expect(send.hasAttribute("inverse")).toBe(true);
    expect(send.getAttribute("variant")).toBe("primary");
    expect(root(view).querySelector('.selbar af-button[data-action="trash"]')!.getAttribute("variant")).toBe("destructive-quiet");
    expect(root(view).querySelector(".selbar button")).toBeNull();
  });

  it("draws the empty-trash action as the destructive quiet button, not a deprecated alias", async () => {
    const { view } = await mount("libMixed");
    Object.defineProperty(view, "admin", { value: true });
    const out = document.createElement("div");
    render((view as unknown as { emptyTrashButton: (n: number) => TemplateResult }).emptyTrashButton(3), out);
    expect(out.querySelector("af-button")!.getAttribute("variant")).toBe("destructive-quiet");
  });

  it("puts the phone's selection actions into the bottom bar component", async () => {
    const { view } = await mount("libMixed", "narrow");
    view.selected = new Set(["img-0001"]);
    await settle(view);
    const bar = root(view).querySelector<HTMLElement>(".selbar af-bottom-nav")!;
    expect(bar.getAttribute("mode")).toBe("actions");
    expect((bar as unknown as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(["send", "album", "trash"]);
  });

  it("opens one filter menu with Format and Sortierung on the phone", async () => {
    const { view } = await mount("libMixed", "narrow");
    const items = (root(view).querySelector('af-menu[label="Sortieren"]') as unknown as { items: { id: string; heading?: boolean }[] }).items;
    expect(items.filter((i) => i.heading).map((i) => i.id)).toEqual(["h-format", "h-sort"]);
    expect(items.some((i) => i.id === "format:pano")).toBe(true);
    expect(items.some((i) => i.id === "sort:newest")).toBe(true);
  });
});
