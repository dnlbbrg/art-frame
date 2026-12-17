// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry, FrameSyncStatus, Home, ImageEntry } from "../src/api/contract";
import { buildFixture, type FixtureName } from "../src/data/fixtures";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import type { LibRail } from "../src/views/library/lib-rail";
import { aggregateSync, frameChip, frameRows, importsBusy, parseLibraryRoute, scopeHref, scopeId, scopeQuery, syncLine, syncText, type Scope } from "../src/views/library/logic";
import "../src/views/library/strings";

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  await import("../src/views/library/library-view");
  await import("../src/views/library/lib-rail");
});
afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

const NOW = Date.parse("2026-12-11T09:30:00Z");
const frames: FrameEntry[] = buildFixture("default", NOW).bootstrap.frames;
const status = (patch: Partial<FrameSyncStatus> = {}): FrameSyncStatus => ({
  state: "done",
  done: 0,
  total: 0,
  imported: 1,
  removed: 0,
  failed: 0,
  synced_at: "2026-12-11T09:24:00Z",
  retry_at: null,
  ...patch,
});
const allDone = (patch: Partial<FrameSyncStatus> = {}): Record<string, FrameSyncStatus> => Object.fromEntries(frames.map((f) => [f.info.device_id, status(patch)]));
const IMPORTS: Scope = { view: "imports", album: null, source: null };
const ALL: Scope = { view: "all", album: null, source: null };

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };

async function settle(view: { updateComplete: Promise<boolean> }): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await view.updateComplete;
  }
}

async function mount(path: string, fixture: FixtureName, size: PanelSize = "wide") {
  const store = new Store();
  const calls: { name: string; req: unknown }[] = [];
  const mock = createMockTransport({ fixture, delayScale: 0 });
  const call = mock.call.bind(mock);
  mock.call = ((name: string, req: unknown) => {
    calls.push({ name, req });
    return call(name as never, req as never);
  }) as typeof mock.call;
  await store.start(mock);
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
  return { store, view, calls, routes };
}

const empty = (view: View) => view.shadowRoot!.querySelector("af-empty");

describe("frame pictures in the library", () => {
  it("rail shows one sub row per frame with its count", async () => {
    const rail = document.createElement("lib-rail") as LibRail;
    rail.frames = frameRows(frames, { ...allDone(), [frames[1]!.info.device_id]: status({ state: "syncing", imported: 3 }) });
    document.body.append(rail);
    await rail.updateComplete;
    const subs = [...rail.shadowRoot!.querySelectorAll(".row.sub")];
    expect(subs.map((r) => r.querySelector(".name")!.textContent)).toEqual(frames.map((f) => f.info.name));
    expect(subs[0]!.querySelector(".count")!.textContent).toBe("1");
    expect(subs[1]!.querySelector("af-spinner")).not.toBeNull();
  });

  it("rail shows the Von Rahmen count on every scope from the start", async () => {
    const { view } = await mount("/library", "framepics");
    const rail = view.shadowRoot!.querySelector("lib-rail") as LibRail;
    const row = [...rail.shadowRoot!.querySelectorAll(".row")].find((r) => r.querySelector(".name")!.textContent === "Von Rahmen")!;
    expect(row.querySelector(".count")!.textContent).toBe("4");
  });

  it("Von Rahmen shows the spinner only while every frame syncs", async () => {
    // framesync: one frame syncs, the others wait
    const { view } = await mount("/library", "framesync");
    const rail = view.shadowRoot!.querySelector("lib-rail") as LibRail;
    const row = [...rail.shadowRoot!.querySelectorAll(".row")].find((r) => r.querySelector(".name")!.textContent === "Von Rahmen")!;
    expect(row.querySelector("af-spinner")).toBeNull();
    expect(row.querySelector(".count")!.textContent).toBe("0");
    const one = { ...allDone(), [frames[1]!.info.device_id]: status({ state: "syncing" }) };
    expect(importsBusy(frames, one)).toBe(false);
    expect(importsBusy(frames, allDone({ state: "syncing" }))).toBe(true);
    expect(importsBusy(frames, {})).toBe(false);
    expect(importsBusy([], {})).toBe(false);
  });

  it("failure line counts only the failing frame or names how many frames fail", () => {
    const [a, b] = [frames[0]!.info.device_id, frames[1]!.info.device_id];
    const at = "2026-12-11T09:45:00Z";
    const single = syncLine(IMPORTS, frames, { ...allDone(), [a]: status({ state: "failed", failed: 2, retry_at: at }) }, false)!;
    expect(syncText(single)).toContain(`${frames[0]!.info.name}: 2 Bilder ließen sich nicht sichern.`);
    const two = syncLine(IMPORTS, frames, { ...allDone(), [a]: status({ state: "failed", failed: 2, retry_at: at }), [b]: status({ state: "failed", failed: 1, retry_at: at }) }, false)!;
    expect(syncText(two)).toContain("3 Bilder auf 2 Rahmen ließen sich nicht sichern.");
    expect(syncText(two)).not.toContain(frames[0]!.info.name);
    setLanguage("en");
    expect(syncText(two)).toContain("3 images on 2 frames could not be saved.");
    setLanguage("de");
  });

  it("rail shows no sub rows with a single frame", () => {
    expect(frameRows(frames.slice(0, 1), allDone())).toEqual([]);
  });

  it("frame route parses and builds imports/<device_id>", () => {
    const parsed = parseLibraryRoute(["imports", "AA0000000002"]);
    expect(parsed).toEqual({ kind: "list", scope: { ...IMPORTS, frame: "AA0000000002" } });
    const scope = { ...IMPORTS, frame: "AA0000000002" };
    expect(scopeHref("", scope)).toBe("/library/imports/AA0000000002");
    expect(scopeId(scope)).toBe("frame:AA0000000002");
    expect(parseLibraryRoute(["imports"])).toEqual({ kind: "list", scope: IMPORTS });
  });

  it("frame scope passes frame to library/list", async () => {
    expect(scopeQuery({ ...IMPORTS, frame: "AA0000000003" }, "")).toEqual({ view: "imports", album: null, query: "", frame: "AA0000000003" });
    const { calls } = await mount("/library/imports/AA0000000003", "framepics");
    const list = calls.filter((c) => c.name === "artframe_studio/library/list").map((c) => c.req as { frame?: string; view: string });
    expect(list.some((r) => r.view === "imports" && r.frame === "AA0000000003")).toBe(true);
  });

  it("aggregate sync state follows the precedence order", () => {
    const order: FrameSyncStatus["state"][] = ["failed", "budget", "syncing", "waiting", "current_only", "done"];
    order.forEach((strong, i) => {
      const weaker = order.slice(i + 1).map((state) => status({ state }));
      expect(aggregateSync([...weaker, status({ state: strong })])!.state).toBe(strong);
    });
    const sum = aggregateSync([status({ state: "syncing", done: 2, total: 5 }), status({ state: "syncing", done: 1, total: 4 })])!;
    expect([sum.done, sum.total]).toEqual([3, 9]);
    expect(aggregateSync([])).toBeNull();
  });

  it("sync line text for every state in de and en", () => {
    const expected: Record<string, [string, string]> = {
      waiting: ["Die Bilder deiner Rahmen werden gleich gesichert.", "Your frames' images will be saved shortly."],
      syncing: ["Sichere Bilder von den Rahmen: 8 von 40", "Saving images from the frames: 8 of 40"],
      done: ["Alles gesichert. Zuletzt geprüft um", "Everything is saved. Last checked at"],
      current_only: [
        "Ohne App-Konto kann Art Frame Studio von einem Rahmen nur das Bild holen, das er gerade zeigt. Mit deinem SwitchBot-App-Konto holt es auch alle anderen Bilder, die auf dem Rahmen gespeichert sind.",
        "Without the app account, Art Frame Studio can only fetch the image a frame is showing right now. With your SwitchBot app account it also fetches every other image stored on the frame.",
      ],
      signed_out: ["Das SwitchBot-App-Konto ist abgemeldet.", "The SwitchBot app account is signed out."],
      failed: ["8 Bilder auf 4 Rahmen ließen sich nicht sichern. Neuer Versuch um", "8 images on 4 frames could not be saved. Trying again at"],
      budget: ["Tageslimit erreicht. Morgen geht es weiter.", "Daily limit reached. Saving continues tomorrow."],
    };
    for (const [lang, at] of [
      ["de", 0],
      ["en", 1],
    ] as const) {
      setLanguage(lang);
      for (const [state, texts] of Object.entries(expected)) {
        const line = syncLine(IMPORTS, frames, allDone({ state: state as FrameSyncStatus["state"], done: 2, total: 10, failed: 2, retry_at: "2026-12-11T09:45:00Z" }), false)!;
        expect(syncText(line), `${lang} ${state}`).toContain(texts[at]);
      }
    }
    setLanguage("de");
    const one = syncLine({ ...IMPORTS, frame: frames[0]!.info.device_id }, frames, allDone({ state: "syncing", done: 2, total: 10 }), false)!;
    expect(syncText(one)).toBe(`Sichere Bilder von ${frames[0]!.info.name}: 2 von 10`);
  });

  it("current only: the line explains the app account and its button opens the settings", async () => {
    const { view, routes } = await mount("/library/imports", "framepics");
    (view as View & { basePath: string }).basePath = "/artframe-studio";
    await settle(view);
    const header = view.shadowRoot!.querySelector("af-page-header")!;
    expect(header.getAttribute("fact")).toBe(
      "Ohne App-Konto kann Art Frame Studio von einem Rahmen nur das Bild holen, das er gerade zeigt. Mit deinem SwitchBot-App-Konto holt es auch alle anderen Bilder, die auf dem Rahmen gespeichert sind.",
    );
    const button = header.querySelector(".actions af-button") as HTMLElement;
    expect(button.textContent!.trim()).toBe("App-Konto verbinden");
    button.click();
    expect(routes).toEqual(["/artframe-studio/settings"]);
  });

  it("connect and retry actions only for admins", () => {
    expect(syncLine(IMPORTS, frames, allDone({ state: "failed", failed: 1 }), true)!.action).toBe("retry");
    expect(syncLine(IMPORTS, frames, allDone({ state: "failed", failed: 1 }), false)!.action).toBeUndefined();
    expect(syncLine(IMPORTS, frames, allDone({ state: "current_only" }), true)!.action).toBe("connect");
    expect(syncLine(IMPORTS, frames, allDone({ state: "current_only" }), false)!.action).toBeUndefined();
    expect(syncLine(IMPORTS, frames, allDone(), true)!.action).toBeUndefined();
    expect(syncLine(IMPORTS, frames, {}, true)).toBeNull();
  });

  it("all images empty state while the first sync runs", async () => {
    const { view } = await mount("/library", "framesync");
    expect(empty(view)!.getAttribute("headline")).toBe("Bilder deiner Rahmen werden gesichert");
    // the upload and import actions stay
    expect(empty(view)!.querySelectorAll("af-button").length).toBe(2);
  });

  it("imports empty state for syncing, done and failed", async () => {
    const syncing = await mount("/library/imports", "framesync");
    expect(empty(syncing.view)!.getAttribute("headline")).toBe("Bilder werden gesichert");
    expect(empty(syncing.view)!.getAttribute("text")).toBe("Sichere Bilder von den Rahmen: 3 von 10");
    document.body.replaceChildren();

    const done = await mount("/library/imports", "empty");
    const doneStore = done.store;
    for (const f of doneStore.state.frames) doneStore.applyEvent({ type: "frame_sync", device_id: f.info.device_id, status: status({ imported: 0 }) });
    await settle(done.view);
    expect(empty(done.view)!.getAttribute("headline")).toBe("Noch keine Bilder von den Rahmen");
    expect(empty(done.view)!.getAttribute("text")).toBe("Sobald ein Rahmen ein Bild meldet, das nicht in der Bibliothek ist, liegt hier eine geschützte Kopie davon.");
    document.body.replaceChildren();

    const failed = await mount("/library/imports", "framesync");
    const id = failed.store.state.frames[1]!.info.device_id;
    failed.store.applyEvent({ type: "frame_sync", device_id: id, status: status({ state: "failed", failed: 2, retry_at: "2026-12-11T09:45:00Z", imported: 0 }) });
    await settle(failed.view);
    expect(empty(failed.view)!.getAttribute("headline")).toBe("Bilder ließen sich nicht sichern");
    const retry = empty(failed.view)!.querySelector("af-button")!;
    expect(retry.textContent).toContain("Jetzt erneut versuchen");
    retry.click();
    await settle(failed.view);
    expect(failed.calls.some((c) => c.name === "artframe_studio/frame_sync/retry")).toBe(true);
  });

  it("current picture chip matches by current_image_id", () => {
    const image = { id: "img-frame-1", title: null, origins: [] } as unknown as ImageEntry;
    const shown = frames.map((f, i) => ({ ...f, current_title: null, current_image_id: i === 0 ? "img-frame-1" : null }));
    const name = frames[0]!.info.name;
    expect(frameChip(image, shown, ALL)).toEqual({ text: name, hint: `Gerade auf ${name}` });
    const titled = { ...image, id: "other", title: "Same" } as ImageEntry;
    const byTitle = frames.map((f) => ({ ...f, current_title: "Same", current_image_id: "img-x" }));
    expect(frameChip(titled, byTitle, ALL)).toBeNull();
  });

  it("chip hint names each frame with its room, a frame without a room by name alone", () => {
    const home: Home = { floors: [], areas: [{ area_id: "wz", name: "Wohnzimmer", icon: null, picture: null, floor_id: null }], labels: [] };
    const image = { id: "img-room", title: null, origins: [] } as unknown as ImageEntry;
    const shown = frames.map((f, i) => ({
      ...f,
      current_image_id: i < 2 ? "img-room" : null,
      info: { ...f.info, name: i === 0 ? "Sofa" : "Flur", area_id: i === 0 ? "wz" : null },
    }));
    expect(frameChip(image, shown, ALL, home)!.hint).toBe("Gerade auf Sofa (Wohnzimmer) und Flur");
    expect(frameChip(image, shown, ALL, home)!.text).toBe("Sofa +1");
  });

  it("the library tiles pass the Home Assistant rooms into the chip hint", async () => {
    const { store, view } = await mount("/library", "default");
    const home: Home = { floors: [], areas: [{ area_id: "wz", name: "Wohnzimmer", icon: null, picture: null, floor_id: null }], labels: [] };
    const first = store.state.frames[0]!;
    (store as unknown as { set(p: object): void }).set({
      home,
      frames: store.state.frames.map((f) => (f === first ? { ...f, info: { ...f.info, name: "Sofa", area_id: "wz" } } : f)),
    });
    await settle(view);
    const grid = view.shadowRoot!.querySelector("lib-grid")!;
    const titles = [...grid.shadowRoot!.querySelectorAll(".chip.frame")].map((c) => c.getAttribute("title"));
    expect(titles).toContain("Gerade auf Sofa (Wohnzimmer)");
  });

  it("removed chip only in imports and frame scopes", () => {
    const device = frames[0]!.info.device_id;
    const image = {
      id: "img-gone",
      title: null,
      origins: [{ device_id: device, album_id: 3, object_key: null, added_at: "2026-12-01T00:00:00Z", removed_at: "2026-12-10T00:00:00Z" }],
    } as unknown as ImageEntry;
    const none = frames.map((f) => ({ ...f, current_image_id: null }));
    const removed = { text: "Entfernt", hint: `Nicht mehr im Album von ${frames[0]!.info.name}. Die Kopie bleibt hier.` };
    expect(frameChip(image, none, IMPORTS)).toEqual(removed);
    expect(frameChip(image, none, { ...IMPORTS, frame: device })).toEqual(removed);
    expect(frameChip(image, none, { ...IMPORTS, frame: frames[1]!.info.device_id })).toBeNull();
    expect(frameChip(image, none, ALL)).toBeNull();
  });

  it("chip hints name the frame in de and en", () => {
    const name = frames[0]!.info.name;
    const shown = frames.map((f, i) => ({ ...f, current_image_id: i === 0 ? "img-frame-1" : null }));
    const image = { id: "img-frame-1", title: null, origins: [] } as unknown as ImageEntry;
    setLanguage("en");
    expect(frameChip(image, shown, ALL)!.hint).toBe(`Now on ${name}`);
    const gone = {
      id: "img-gone",
      title: null,
      origins: [{ device_id: frames[0]!.info.device_id, album_id: 3, object_key: null, added_at: "2026-12-01T00:00:00Z", removed_at: "2026-12-10T00:00:00Z" }],
    } as unknown as ImageEntry;
    expect(
      frameChip(
        gone,
        frames.map((f) => ({ ...f, current_image_id: null })),
        IMPORTS,
      ),
    ).toEqual({
      text: "Removed",
      hint: `No longer in the album of ${name}. The copy stays here.`,
    });
  });

  it("store applies frame_sync live events", async () => {
    const store = new Store();
    await store.start(createMockTransport({ fixture: "framesync", delayScale: 0 }));
    const id = store.state.frames[0]!.info.device_id;
    expect(store.state.frameSync[id]!.state).toBe("syncing");
    store.applyEvent({ type: "frame_sync", device_id: id, status: status({ imported: 7 }) });
    expect(store.state.frameSync[id]).toEqual(status({ imported: 7 }));
    expect(Object.keys(store.state.frameSync)).toHaveLength(store.state.frames.length);
  });
});
