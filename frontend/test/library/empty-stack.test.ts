// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AfEmpty } from "../../src/components/af-empty";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

/** The library's empty states: the page tier every view uses, copy and actions per source. */

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };

async function mount(path: string, fixture = "nopictures", size: PanelSize = "wide"): Promise<{ store: Store; view: View }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const view = document.createElement("af-view-library") as unknown as View;
  view.route = parseRoute(path);
  host.append(view);
  document.body.append(host);
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
  return { store, view };
}

const state = (view: View): AfEmpty => view.shadowRoot!.querySelector<AfEmpty>("af-empty.state")!;
const actions = (view: View): [string, string | null][] => [...state(view).querySelectorAll(":scope > af-button")].map((b) => [(b.textContent ?? "").trim(), b.getAttribute("variant")]);

describe("library empty states use the page tier of every other view", () => {
  for (const [path, fixture] of [
    ["/library", "nopictures"],
    ["/library/source/upload", "nopictures"],
    ["/library/source/media_source", "nopictures"],
    ["/library/imports", "nopictures"],
    ["/library/trash", "nopictures"],
    ["/library/album/album-urlaub", "default"],
  ] as const) {
    it(`${path}: default page tier, no centred stack column`, async () => {
      const { view } = await mount(path, fixture);
      const empty = state(view);
      // the wall, the frames and the schedules use the plain page tier; the library looks like them (one piece)
      expect(empty.hasAttribute("stack")).toBe(false);
      expect(empty.getAttribute("tier") ?? "page").toBe("page");
    });
  }

  it("no library empty state asks for the stack variant", () => {
    const view = readFileSync(join(__dirname, "../../src/views/library/library-view.ts"), "utf8");
    expect(view).not.toMatch(/<af-empty[^>]*\sstack[\s>]/);
  });
});

describe("copy and actions follow the source", () => {
  it("Alle Bilder: the general sentence, upload first", async () => {
    const { view } = await mount("/library");
    expect(state(view).getAttribute("headline")).toBe("Noch keine Bilder");
    expect(state(view).getAttribute("text")).toBe("Deine Bilder liegen hier in Home Assistant, ohne die Grenze von 10 Bildern pro Rahmen.");
    expect(actions(view)).toEqual([
      ["Bilder hochladen", "primary"],
      ["Aus Medien importieren", "quiet"],
    ]);
  });

  it("Hochgeladen: says nothing was uploaded, upload is the one action", async () => {
    const { view } = await mount("/library/source/upload");
    expect(state(view).getAttribute("headline")).toBe("Noch nichts hochgeladen");
    expect(state(view).getAttribute("text")).toBe("Fotos vom Rechner oder Handy liegen hier. Von hier gehen sie auf jeden Rahmen.");
    expect(actions(view)).toEqual([["Bilder hochladen", "primary"]]);
  });

  it("Medienquellen: speaks of the import, the import leads and upload follows", async () => {
    const { view } = await mount("/library/source/media_source");
    expect(state(view).getAttribute("headline")).toBe("Noch nichts aus Medien importiert");
    expect(state(view).getAttribute("text")).toBe("Bilder aus den Medien von Home Assistant kommen als Kopie hierher. Das Original bleibt, wo es ist.");
    expect(actions(view)).toEqual([
      ["Aus Medien importieren", "primary"],
      ["Bilder hochladen", "quiet"],
    ]);
  });

  it("Medienquellen in English", async () => {
    setLanguage("en");
    const { view } = await mount("/library/source/media_source");
    expect(state(view).getAttribute("headline")).toBe("Nothing imported from media yet");
    expect(actions(view)).toEqual([
      ["Import from media", "primary"],
      ["Upload images", "quiet"],
    ]);
  });

  it("Von Rahmen: pictures arrive once a frame reports what it shows", async () => {
    const { view } = await mount("/library/imports");
    expect(state(view).getAttribute("headline")).toBe("Noch keine Bilder von den Rahmen");
    expect(state(view).getAttribute("text")).toBe("Sobald ein Rahmen ein Bild meldet, das nicht in der Bibliothek ist, liegt hier eine geschützte Kopie davon.");
  });
});

describe("the frames above the statement are the household's own", () => {
  for (const size of ["wide", "narrow"] as const) {
    it(`each frame carries its name under it (${size})`, async () => {
      const { store, view } = await mount("/library/source/media_source", "nopictures", size);
      const wraps = [...state(view).querySelectorAll('[slot="object"] .frame-wrap')];
      const shown = store.state.frames.filter((f) => f.current_url);
      expect(shown.length).toBeGreaterThan(1);
      expect(wraps.map((w) => w.querySelector("af-frame + .name")?.textContent)).toEqual(shown.map((f) => f.info.name));
    });
  }
});
