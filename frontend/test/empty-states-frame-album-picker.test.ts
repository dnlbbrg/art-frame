// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { AfFrameAlbum, AlbumLoad } from "../src/views/frames/frame-album";
import type { AfFramePicker, AfPickerUpload } from "../src/views/frames/frame-picker";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import { REAUTH_HREF } from "../src/nav";

beforeAll(async () => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  await import("../src/views/frames/frame-album");
  await import("../src/views/frames/frame-picker");
});

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
  setLanguage("de", "24");
});

async function rig(fixture = "default", options: { empty?: boolean; size?: PanelSize } = {}): Promise<{ store: Store; host: HTMLElement }> {
  const mock = createMockTransport({ delayScale: 0, fixture });
  const transport: Transport = {
    call: (async (type: string, payload: unknown) => {
      if (type === "artframe_studio/library/list" && options.empty) return { images: [], next_cursor: null, total: 0 };
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: (h) => mock.subscribe(h),
    upload: (f, o) => mock.upload(f, o),
    uploadBackground: (f, n, o) => mock.uploadBackground(f, n, o),
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: options.size ?? "wide" });
  document.body.append(host);
  hosts.push(host);
  return { store, host };
}

async function settle(el: { updateComplete: Promise<unknown> }, rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

const entries = (n: number) => Array.from({ length: n }, (_, i) => ({ image_index: i + 1, on_frame: i === 0, title: null, proxied_thumb_url: `/t${i}` })) as never;

async function album(fixture: string, load: AlbumLoad, props: { admin?: boolean; gen1?: boolean; lang?: string } = {}): Promise<AfFrameAlbum> {
  setLanguage(props.lang ?? "de", "24");
  const { host } = await rig(fixture);
  const el = document.createElement("af-frame-album") as AfFrameAlbum;
  el.load = load;
  el.admin = props.admin ?? true;
  el.gen1 = props.gen1 ?? false;
  el.settingsHref = "/artframe/settings";
  host.append(el);
  await settle(el);
  return el;
}

const $ = <T extends Element = HTMLElement>(el: Element, sel: string): T | null => el.shadowRoot?.querySelector<T>(sel) ?? null;
const text = (el: Element | null): string | undefined => el?.textContent?.trim();

describe("frame album states", () => {
  const noApp: AlbumLoad = { status: "error", code: "app_not_connected" };

  it("B10: no app account, admin gets the sentence and the connect action", async () => {
    const a = await album("noapp", noApp);
    const notice = $(a, "af-notice")!;
    expect(notice.getAttribute("text")).toBe("Welche Bilder auf dem Rahmen liegen, siehst du nur mit dem SwitchBot-App-Konto. Senden geht auch ohne.");
    expect($(a, "af-banner")).toBeNull();
    const button = $(notice, "af-button") ?? notice.querySelector("af-button");
    expect(text(button)).toBe("App-Konto verbinden");
    expect(button?.getAttribute("variant")).toBe("secondary");
    const navigated: string[] = [];
    a.addEventListener("af-navigate", (e) => navigated.push((e as CustomEvent<string>).detail));
    button!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(navigated).toEqual(["/artframe/settings"]);
  });

  it("B10: no app account, a non admin reads the sentence without an action", async () => {
    const a = await album("noapp", noApp, { admin: false });
    expect($(a, "af-notice")?.getAttribute("text")).toContain("siehst du nur mit dem SwitchBot-App-Konto");
    expect($(a, "af-button")).toBeNull();
    expect(a.shadowRoot?.querySelector("af-notice af-button")).toBeNull();
  });

  it("B11: app account signed out, notice text and the sign in action", async () => {
    const a = await album("appauth", { status: "error", code: "app_auth_failed" });
    const notice = $(a, "af-notice")!;
    expect(notice.getAttribute("text")).toBe("Das SwitchBot-App-Konto ist abgemeldet");
    expect(notice.getAttribute("detail")).toBe("Das Album ist pausiert, bis du dich neu anmeldest. Senden geht weiter.");
    const button = notice.querySelector("af-button")!;
    expect(text(button)).toBe("Neu anmelden");
    expect(button.getAttribute("href")).toBe(REAUTH_HREF);
    expect(button.getAttribute("icon")).toBe("external");
    expect($(a, "af-banner")).toBeNull();
    const en = await album("appauth", { status: "error", code: "app_auth_failed" }, { lang: "en" });
    expect($(en, "af-notice")?.getAttribute("text")).toBe("The SwitchBot app account is signed out");
  });

  it("B12: album listing failed, headline, detail and retry", async () => {
    const a = await album("albumerror", { status: "error", code: "unknown" });
    const err = $(a, "af-inline-error")!;
    expect(err.getAttribute("headline")).toBe("Album gerade nicht abrufbar");
    expect(err.getAttribute("message")).toBe("Die SwitchBot-Cloud hat nicht geantwortet.");
    expect(err.getAttribute("retry-label")).toBe("Erneut versuchen");
    let retried = 0;
    a.addEventListener("af-retry", () => (retried += 1));
    err.shadowRoot!.querySelector<HTMLElement>("af-button")!.click();
    expect(retried).toBe(1);
    const en = await album("albumerror", { status: "error", code: "unknown" }, { lang: "en" });
    expect($(en, "af-inline-error")?.getAttribute("headline")).toBe("Album not available right now");
  });

  it("B14: frame full and no app account, only the stored pictures and the connect action", async () => {
    const a = await album("fullnoapp", { status: "ready", entries: entries(10), capacity: 10 });
    const notice = $(a, "af-notice")!;
    expect(notice.getAttribute("text")).toBe("Rahmen voll, es wird nichts gelöscht.");
    expect(notice.getAttribute("detail")).toContain("Verbinde das App-Konto");
    expect(text(notice.querySelector("af-button"))).toBe("App-Konto verbinden");
    expect(a.shadowRoot!.querySelectorAll(".cell")).toHaveLength(10);
    const en = await album("fullnoapp", { status: "ready", entries: entries(10), capacity: 10 }, { lang: "en" });
    expect($(en, "af-notice")?.getAttribute("text")).toBe("Frame full, nothing gets deleted.");
  });

  it("B14: a non admin never reads that the app account is missing (the backend sends none to every non admin)", async () => {
    const a = await album("fullnoapp", { status: "ready", entries: entries(10), capacity: 10 }, { admin: false });
    expect($(a, "af-notice")).toBeNull();
    expect($(a, ".count")?.textContent).toContain("10 von 10");
  });

  it("B14: free places are words, never boxes", async () => {
    const a = await album("noapp", { status: "ready", entries: entries(3), capacity: 10 });
    expect(a.shadowRoot!.querySelectorAll(".cell")).toHaveLength(3);
    expect($(a, ".free")).toBeNull();
    expect($(a, ".count")?.textContent).toContain("3 von 10");
    expect($(a, "af-notice")).toBeNull();
  });

  it("a landscape frame gets landscape tiles, since the proxy turns its thumbs as it hangs", async () => {
    const a = await album("noapp", { status: "ready", entries: entries(2), capacity: 10 });
    expect(a.getAttribute("orientation")).toBe("portrait");
    a.orientation = "landscape";
    await settle(a);
    expect(a.getAttribute("orientation")).toBe("landscape");
    const css = (a.constructor as unknown as { styles: unknown[] }).styles.flat().map(String).join("");
    expect(css.replace(/\s+/g, " ")).toMatch(/:host\(\[orientation="landscape"\]\) \.thumb \{ aspect-ratio: 4 \/ 3; \}/);
  });

  it("B15: gen 1 hint is a notice, not a banner", async () => {
    const a = await album("default", { status: "ready", entries: entries(3), capacity: 10 }, { gen1: true });
    expect($(a, "af-notice")?.getAttribute("text")).toBe("Auf diesem Modell laufen neue Bilder nicht in der eigenen Diashow des Rahmens mit. Deine Diashows betrifft das nicht.");
    expect($(a, "af-banner")).toBeNull();
    expect(a.shadowRoot!.querySelector("af-notice af-button")).toBeNull();
  });

  it("L3: album loading shows words and a progress line, no skeleton boxes", async () => {
    const a = await album("default", { status: "loading" });
    expect(a.shadowRoot!.querySelectorAll("af-skeleton")).toHaveLength(0);
    expect($(a, "af-progress-line")?.getAttribute("text")).toBe("Rahmen wird nach seinem Album gefragt");
    const en = await album("default", { status: "loading" }, { lang: "en" });
    expect($(en, "af-progress-line")?.getAttribute("text")).toBe("Asking the frame for its album");
  });
});

describe("frame picker empty states", () => {
  async function picker(fixture: string, setup: (p: AfFramePicker) => void = () => {}, options: { empty?: boolean } = {}): Promise<{ p: AfFramePicker; store: Store }> {
    const { host, store } = await rig(fixture, options);
    const p = document.createElement("af-frame-picker") as AfFramePicker;
    p.deviceId = store.state.frames[0]!.info.device_id;
    setup(p);
    host.append(p);
    p.open = true;
    await settle(p, 10);
    return { p, store };
  }

  it("B18: library empty names the frame and offers the primary upload", async () => {
    const { p, store } = await picker("nopictures");
    const up = $<AfPickerUpload>(p, "af-picker-upload")!;
    await settle(up);
    expect(up.getAttribute("headline")).toBe("Noch keine Bilder");
    expect(up.getAttribute("text")).toBe(`Lade ein Bild hoch, dann sendest du es gleich hier an ${store.frameName(store.state.frames[0]!.info.device_id)}.`);
    const button = $(up, "af-button")!;
    expect(text(button)).toBe("Bilder hochladen");
    expect(button.getAttribute("variant")).toBe("primary");
    expect(button.getAttribute("icon")).toBe("upload");
  });

  it("B18: an empty library shows neither the album column nor the search, and the drop hint is centred under the statement", async () => {
    const { p } = await picker("nopictures");
    expect($(p, "af-filter-register")).toBeNull();
    expect($(p, "af-field")).toBeNull();
    const { AfPickerUpload } = await import("../src/views/frames/frame-picker");
    const css = [(AfPickerUpload as unknown as { styles: unknown }).styles]
      .flat(Infinity)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join(" ");
    // the hint stands on the statement's own centred column, its words centred like the statement's
    expect(css).toMatch(/\.hint \{[^}]*width: var\(--af-statement-max\)[^}]*margin: var\(--af-space-3\) auto 0[^}]*text-align: center/);
  });

  it("B18: the drop zone has no dashed border and takes the shared outline only while dragging", async () => {
    const { AfPickerUpload } = await import("../src/views/frames/frame-picker");
    const css = [(AfPickerUpload as unknown as { styles: unknown }).styles]
      .flat(Infinity)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join(" ");
    expect(css).not.toMatch(/dashed|dotted/);
    expect(css).toMatch(/\.drop\.over \{[^}]*outline: var\(--af-border-drop\)/);
    expect(css).not.toMatch(/\.drop \{[^}]*(border|outline|background)/);
  });

  it("B19: album empty names the album and offers the primary upload", async () => {
    const { p, store } = await picker("default", () => {}, { empty: true });
    const album = store.state.albums[0]!;
    // the register is hidden while the whole library is empty: the album state is set directly
    (p as unknown as { album: string }).album = album.id;
    await settle(p, 10);
    const up = $<AfPickerUpload>(p, "af-picker-upload")!;
    expect(up.getAttribute("headline")).toBe(`Noch nichts in ${album.name}`);
    expect(up.getAttribute("text")).toBe("Was du hier hochlädst, kommt direkt in dieses Album.");
    expect(up.getAttribute("album-id")).toBe(album.id);
    await settle(up);
    expect($(up, "af-button")?.getAttribute("variant")).toBe("primary");
  });

  it("B20: search without a hit, headline with the query, and clearing empties the query", async () => {
    const { p } = await picker("default", () => {}, { empty: true });
    (p as unknown as { search: string }).search = "Hafen";
    await settle(p, 10);
    const empty = $(p, "af-empty")!;
    expect(empty.getAttribute("headline")).toBe("Kein Bild zu „Hafen“");
    expect(empty.getAttribute("text")).toBe("Prüfe die Schreibweise oder suche nach einem Teil des Titels.");
    const button = empty.querySelector("af-button")!;
    expect(text(button)).toBe("Suche löschen");
    expect(button.getAttribute("icon")).toBe("close");
    expect(button.getAttribute("variant")).toBe("secondary");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle(p, 10);
    expect((p as unknown as { search: string }).search).toBe("");
    expect($(p, "af-picker-upload")?.getAttribute("headline")).toBe("Noch keine Bilder");
  });

  it("B20: english headline", async () => {
    setLanguage("en", "24");
    const { p } = await picker("default", () => {}, { empty: true });
    (p as unknown as { search: string }).search = "harbour";
    await settle(p, 10);
    expect($(p, "af-empty")?.getAttribute("headline")).toBe("No image matches “harbour”");
  });
});
