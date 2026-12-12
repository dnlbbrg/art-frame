// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it, vi } from "vitest";
import type { FixtureName } from "../src/data/fixtures";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import { AfViewFrames } from "../src/views/frames/frames-view";
import type { AfFrameUnit } from "../src/views/frames/frame-unit";
import "../src/views/frames/frames-view";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

interface Rig {
  store: Store;
  host: HTMLElement;
  calls: string[];
  libraryDown: { value: boolean };
}

async function rig(fixture: FixtureName): Promise<Rig> {
  const mock = createMockTransport({ delayScale: 0, fixture });
  const calls: string[] = [];
  const libraryDown = { value: false };
  const transport: Transport = {
    call: (async (type: string, payload: unknown) => {
      calls.push(type);
      if (type === "artframe_studio/library/list" && libraryDown.value) throw new Error("down");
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
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host, calls, libraryDown };
}

async function view(r: Rig): Promise<AfViewFrames> {
  const el = document.createElement("af-view-frames") as AfViewFrames;
  Object.assign(el, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
  r.host.append(el);
  for (let i = 0; i < 6; i += 1) {
    await el.updateComplete;
    await new Promise((ok) => setTimeout(ok, 0));
  }
  return el;
}

type EmptyEl = HTMLElement & { headline: string; text: string; lead: string; hint: string; causes: string[]; updateComplete: Promise<unknown> };
const emptyOf = (v: AfViewFrames): EmptyEl => v.shadowRoot!.querySelector<EmptyEl>("af-empty")!;
/** The library tray is its own element: its content lives in its shadow root. */
const trayOf = async (v: AfViewFrames): Promise<ShadowRoot> => {
  const el = v.shadowRoot!.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>("af-frames-tray")!;
  await el.updateComplete;
  return el.shadowRoot!;
};
const label = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const header = (v: AfViewFrames) => v.shadowRoot!.querySelector<HTMLElement & { fact: string }>("af-page-header")!;

describe("frames page empty states (empty-states-frames-list)", () => {
  it("B1: the account reports no frame (admin): causes, search again, open the integration", async () => {
    setLanguage("de");
    const r = await rig("rescanNone");
    let done!: () => void;
    const rescan = vi.spyOn(r.store, "rescanFrames").mockReturnValue(new Promise<boolean>((ok) => (done = () => ok(false))));
    const v = await view(r);
    const empty = emptyOf(v);
    expect(empty.headline).toBe("Noch keine Rahmen");
    // the fact first, then the line that introduces the three causes
    expect(empty.lead).toBe("Dein SwitchBot-Konto ist verbunden, meldet aber keinen Rahmen.");
    expect(empty.text).toBe("Prüfe in der SwitchBot-App:");
    expect(empty.causes).toHaveLength(3);
    expect(v.shadowRoot!.querySelector("af-frame")).toBeNull();
    const [search, open] = [...empty.querySelectorAll("af-button")];
    expect(label(search)).toBe("Erneut suchen");
    expect(search?.getAttribute("variant")).toBe("primary");
    expect(search?.getAttribute("icon")).toBe("rotate");
    expect(label(open)).toBe("Integration öffnen");
    expect(open?.getAttribute("variant")).toBe("quiet");
    const go = vi.fn();
    v.addEventListener("af-navigate", (e) => go((e as CustomEvent).detail));
    (open as HTMLElement).click();
    expect(go).toHaveBeenCalledWith("/config/integrations/integration/artframe_studio");
    (search as HTMLElement).click();
    await v.updateComplete;
    expect(rescan).toHaveBeenCalledTimes(1);
    expect(search?.hasAttribute("loading")).toBe(true);
    done();
    await vi.waitFor(() => expect(search?.hasAttribute("loading")).toBe(false));
    setLanguage("en");
    await v.updateComplete;
    expect(emptyOf(v).headline).toBe("No frames yet");
    setLanguage("de");
  });

  it("B1: the account reports no frame (no admin): no buttons, the causes end with the admin line", async () => {
    setLanguage("de");
    const r = await rig("wallNoFramesNonAdmin");
    const v = await view(r);
    const empty = emptyOf(v);
    expect(empty.headline).toBe("Noch keine Rahmen");
    expect(empty.querySelector("af-button")).toBeNull();
    expect(empty.hint).toBe("Ein Home-Assistant-Admin kann erneut suchen.");
  });

  it("B2: every frame is offline: the time and count, Erneut prüfen, the frames keep their image", async () => {
    setLanguage("de");
    const r = await rig("framesAllOffline");
    const v = await view(r);
    expect(header(v).fact).toMatch(/^Kein Rahmen erreichbar\. Seit \d{1,2}:\d{2} meldet sich keiner deiner 4 Rahmen bei der SwitchBot-Cloud\./);
    const button = v.shadowRoot!.querySelector("af-page-header af-button");
    expect(label(button)).toBe("Erneut prüfen");
    expect(button?.getAttribute("variant")).toBe("primary");
    expect(button?.getAttribute("icon")).toBe("rotate");
    const frames = [...v.shadowRoot!.querySelectorAll<AfFrameUnit>("af-frame-unit")].flatMap((u) => [...(u.shadowRoot?.querySelectorAll("af-frame") ?? [])]);
    expect(frames.length).toBe(4);
    expect(frames.every((f) => f.getAttribute("state") === "offline" && f.getAttribute("src"))).toBe(true);
    const before = r.calls.filter((c) => c === "artframe_studio/bootstrap").length;
    (button as HTMLElement).click();
    await vi.waitFor(() => expect(r.calls.filter((c) => c === "artframe_studio/bootstrap").length).toBeGreaterThan(before));
    setLanguage("en");
    await v.updateComplete;
    expect(header(v).fact).toMatch(/^No frame reachable\. None of your 4 frames has checked in/);
    setLanguage("de");
  });

  it("B4b: a frame that never reported an image: Noch ohne Bild and no battery figure", async () => {
    setLanguage("de");
    const r = await rig("framesNoImage");
    const v = await view(r);
    const id = r.store.state.frames[0]!.info.device_id;
    const unit = v.shadowRoot!.querySelector<AfFrameUnit>(`af-frame-unit[device-id="${id}"]`)!;
    await unit.updateComplete;
    expect(label(unit.shadowRoot!.querySelector(".state"))).toBe("Noch ohne Bild");
    expect(unit.shadowRoot!.querySelector("af-frame")?.getAttribute("state")).toBe("empty");
    // the low battery (12 %) would be a fact line on a frame that reported
    expect(unit.shadowRoot!.querySelector(".fact.battery, .runtime")).toBeNull();
    expect(label(unit.shadowRoot!.querySelector("article"))).not.toMatch(/Akku|12\s*%/);
  });

  it("B16: the library is empty: one sentence and the secondary upload, no dashed border", async () => {
    setLanguage("de");
    const r = await rig("nopictures");
    const v = await view(r);
    const tray = await trayOf(v);
    const empty = tray.querySelector<EmptyEl>("af-empty")!;
    expect(empty.getAttribute("tier")).toBe("section");
    expect(empty.headline).toBe("Noch keine Bilder in der Bibliothek. Lade welche hoch, dann sendest du sie von hier an einen Rahmen.");
    const upload = tray.querySelector(".state af-button.upload");
    expect(label(upload)).toBe("Bilder hochladen");
    expect(upload?.getAttribute("variant")).toBe("secondary");
    expect(upload?.getAttribute("icon")).toBe("upload");
    expect(tray.querySelector("af-picker-upload")).toBeNull();
    const { AfFramesTray } = await import("../src/views/frames/frames-tray");
    const css = [AfViewFrames.styles, AfFramesTray.styles]
      .flat(3)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join("\n");
    expect(css).not.toMatch(/dashed/);
  });

  it("B17: the library does not load: the inline error retries the fetch", async () => {
    setLanguage("de");
    const r = await rig("default");
    r.libraryDown.value = true;
    const v = await view(r);
    const tray = await trayOf(v);
    const error = await vi.waitFor(() => {
      const e = tray.querySelector<HTMLElement & { headline: string; message: string; retryLabel: string }>("af-inline-error");
      expect(e).toBeTruthy();
      return e!;
    });
    expect(error.headline).toBe("Bilder gerade nicht abrufbar");
    expect(error.message).toBe("Die Bibliothek hat nicht geantwortet. Deine Rahmen laufen weiter.");
    expect(error.retryLabel).toBe("Erneut versuchen");
    expect(error.message).not.toContain("down");
    r.libraryDown.value = false;
    const before = r.calls.filter((c) => c === "artframe_studio/library/list").length;
    error.dispatchEvent(new CustomEvent("af-retry", { bubbles: true, composed: true }));
    await vi.waitFor(() => expect(r.calls.filter((c) => c === "artframe_studio/library/list").length).toBe(before + 1));
    await vi.waitFor(() => expect(tray.querySelector("af-inline-error")).toBeNull());
  });

  it("B24: every frame online and no schedule: the sentence with the count and Diashow anlegen in its row", async () => {
    setLanguage("de");
    const r = await rig("framesNoSchedule");
    const v = await view(r);
    expect(header(v).fact).toBe("Alle 4 Rahmen online. Keine Diashow läuft, jedes Bild bleibt, bis du es wechselst.");
    const button = v.shadowRoot!.querySelector("af-page-header af-button");
    expect(label(button)).toBe("Diashow anlegen");
    expect(button?.getAttribute("variant")).toBe("secondary");
    expect(button?.getAttribute("icon")).toBe("plus");
    const go = vi.fn();
    v.addEventListener("af-navigate", (e) => go((e as CustomEvent).detail));
    (button as HTMLElement).click();
    expect(go).toHaveBeenCalledWith("/af/schedules/new");
    r.store.state = { ...r.store.state, isAdmin: false };
    v.requestUpdate();
    await v.updateComplete;
    expect(v.shadowRoot!.querySelector("af-page-header af-button")).toBeNull();
  });

  it("B24: every room reads Ohne Diashow while no schedule runs, and not otherwise", async () => {
    setLanguage("de");
    const r = await rig("housenoschedule");
    const none = await view(r);
    expect(header(none).fact).toContain("Keine Diashow läuft");
    const rooms = none.shadowRoot!.querySelectorAll(".room .room-fact");
    expect(rooms.length).toBeGreaterThan(0);
    expect([...rooms].filter((n) => label(n) === "Ohne Diashow").length).toBeGreaterThan(0);
    const busy = await view(await rig("housetidy"));
    expect(label(busy.shadowRoot!.querySelector(".room"))).not.toContain("Ohne Diashow");
  });

  it("B16: a file dropped on the empty tray goes through the shared upload and refreshes the library", async () => {
    setLanguage("de");
    const r = await rig("nopictures");
    const v = await view(r);
    const empty = (await trayOf(v)).querySelector(".panel")!;
    expect((await trayOf(v)).querySelector("af-empty")).toBeTruthy();
    const drop = new Event("drop", { cancelable: true }) as Event & { dataTransfer?: unknown };
    drop.dataTransfer = { types: ["Files"], files: [new File(["x"], "a.png", { type: "image/png" })] };
    const up = vi.spyOn(r.store.actions, "upload");
    empty.dispatchEvent(drop);
    await vi.waitFor(() => expect(up).toHaveBeenCalledTimes(1));
    expect(drop.defaultPrevented).toBe(true);
  });

  it("B16: a non admin dropping a file on the empty tray starts no upload and leaves the drop alone", async () => {
    setLanguage("de");
    const r = await rig("nopictures");
    r.store.state = { ...r.store.state, isAdmin: false };
    const v = await view(r);
    const empty = (await trayOf(v)).querySelector(".panel")!;
    const files = { types: ["Files"], files: [new File(["x"], "a.png", { type: "image/png" })] };
    const drop = new Event("drop", { cancelable: true }) as Event & { dataTransfer?: unknown };
    drop.dataTransfer = files;
    const over = new Event("dragover", { cancelable: true }) as Event & { dataTransfer?: unknown };
    over.dataTransfer = files;
    const up = vi.spyOn(r.store.actions, "upload");
    empty.dispatchEvent(over);
    empty.dispatchEvent(drop);
    await new Promise((res) => setTimeout(res, 20));
    expect(up).not.toHaveBeenCalled();
    expect(drop.defaultPrevented).toBe(false);
    expect(over.defaultPrevented).toBe(false);
  });

  it("source: the integration page address lives only in nav.ts", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["views/frames/frames-view.ts", "views/onboarding/onboarding-view.ts", "views/schedules/logic.ts"]) {
      expect(readFileSync(`${process.cwd()}/src/${f}`, "utf8")).not.toContain("/config/integrations/integration/artframe_studio");
    }
  });
});
