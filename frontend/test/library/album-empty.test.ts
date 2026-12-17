// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import { mountLibrary } from "../support/library-rig";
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
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

/** The library view on the mock data at one size; collects the routes it asks the shell for. */
async function mount(path: string, size: PanelSize) {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const routes: string[] = [];
  host.addEventListener("af-navigate", (e) => routes.push((e as CustomEvent<string>).detail));
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  await settle(view);
  return { store, view, routes };
}

const empty = (view: View) => view.shadowRoot!.querySelector("af-empty")!;
const buttons = (view: View) => [...empty(view).querySelectorAll("af-button")];

describe("empty album", () => {
  it("asks for no drag on narrow, where no rail takes drops, and keeps the primary first", async () => {
    const { view } = await mount("/library/album/album-urlaub", "narrow");
    expect(empty(view).getAttribute("hint")).toBe("");
    const list = buttons(view);
    expect(list.map((b) => b.getAttribute("variant"))[0]).toBe("primary");
    expect(list.length).toBe(2);
  });

  it("names the page as the drop target where a pointer drags", async () => {
    const { view } = await mount("/library/album/album-urlaub", "wide");
    expect(empty(view).getAttribute("hint")).toBe("Du kannst Bilder auch auf die Seite ziehen.");
    expect(buttons(view).some((b) => b.hasAttribute("block"))).toBe(false);
  });

  it("admin: upload and library side by side, upload first as the one primary, the hint names the page", async () => {
    const { view } = await mountLibrary("/library/album/album-urlaub");
    const list = [...view.shadowRoot!.querySelector("af-empty")!.querySelectorAll("af-button")];
    expect(list.map((b) => [b.textContent!.trim(), b.getAttribute("variant")])).toEqual([
      ["Hochladen", "primary"],
      ["Aus der Bibliothek hinzufügen", "secondary"],
    ]);
  });

  it("member: the library entry alone, as the primary, and no hint about dragging files", async () => {
    const { view } = await mountLibrary("/library/album/album-urlaub", { admin: false });
    const empty = view.shadowRoot!.querySelector("af-empty")!;
    expect([...empty.querySelectorAll("af-button")].map((b) => [b.textContent!.trim(), b.getAttribute("variant")])).toEqual([["Aus der Bibliothek hinzufügen", "primary"]]);
    expect(empty.getAttribute("hint")).toBe("");
  });

  it("adds pictures already in the library: selection mode in Alle Bilder targets this album", async () => {
    const { store, view, routes } = await mount("/library/album/album-urlaub", "narrow");
    const fill = buttons(view).find((b) => b.dataset.action === "fill")!;
    expect(fill.textContent).toContain("Aus der Bibliothek hinzufügen");
    fill.click();
    expect(routes.at(-1)).toBe("/library");
    view.route = parseRoute("/library");
    await settle(view);
    const tab = () => view.shadowRoot!.querySelector<HTMLButtonElement>(".selbar [data-action=album]")!;
    expect(tab()).toBeTruthy();
    expect(tab().textContent).toContain("Hinzufügen (0)");
    expect(tab().disabled).toBe(true);
    // one rule on every width: the helper shows next to the disabled add action, which reads as the primary
    expect(view.shadowRoot!.querySelector(".selbar")!.textContent).toContain("Wähle Bilder aus");
    expect(tab().getAttribute("variant")).toBe("primary");
    expect([...view.shadowRoot!.querySelectorAll(".selbar [data-action]")].length).toBe(1);
    const id = Object.values(store.state.libraries).flatMap((c) => c.images)[0]!.id;
    view.selected = new Set([id]);
    await settle(view);
    tab().click();
    await settle(view);
    expect(store.image(id)!.albums).toContain("album-urlaub");
    expect(store.album("album-urlaub")!.image_ids).toEqual([id]);
    expect(routes.at(-1)).toBe("/library/album/album-urlaub");
  });

  it("fills an album in its own picker mode on wide: context from the start, one add action, cancel returns", async () => {
    const { view, routes } = await mount("/library/album/album-urlaub", "wide");
    buttons(view)
      .find((b) => b.dataset.action === "fill")!
      .click();
    view.route = parseRoute("/library");
    await settle(view);
    const root = view.shadowRoot!;
    expect(root.querySelector("af-page-header")!.getAttribute("heading")).toBe("Bilder für „Urlaub 2026“ wählen");
    const bar = () => root.querySelector(".selbar")!;
    expect(bar().textContent).toContain("Wähle Bilder aus");
    expect([...bar().querySelectorAll("[data-action]")].map((b) => (b as HTMLElement).dataset.action)).toEqual(["cancel", "album"]);
    expect(bar().querySelector("[data-action=album]")!.hasAttribute("disabled")).toBe(true);
    bar().querySelector<HTMLElement>("[data-action=cancel]")!.click();
    await settle(view);
    expect(routes.at(-1)).toBe("/library/album/album-urlaub");
  });
});

describe("library header", () => {
  it("leaves uploading to the toolbar icon (decision 4) and takes the shell's af-upload into its own queue", async () => {
    const { view } = await mount("/library", "wide");
    const header = view.shadowRoot!.querySelector("af-page-header")!;
    expect([...header.querySelectorAll("af-button")].map((b) => b.getAttribute("icon"))).toEqual(["media"]);
    const input = view.shadowRoot!.querySelector<HTMLInputElement>("input.files")!;
    let clicked = 0;
    input.click = () => void (clicked += 1);
    view.dispatchEvent(new CustomEvent("af-upload"));
    expect(clicked).toBe(1);
  });
});
