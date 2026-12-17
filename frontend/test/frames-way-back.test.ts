// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import type { NavigateEvent } from "../src/events";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import { withFrom } from "../src/return-path";
import type { AfFrameAlbum } from "../src/views/frames/frame-album";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import "../src/views/frames/frame-detail";
import { TOOLBAR_BACK_EVENT, type ToolbarBack } from "../src/views/mobile/chrome";
import { mount as mountWall, settle as settleWall } from "./helpers/wall-view-rig";

const BASE = "/af";
const FRAME = "AA0000000003";

async function rig(size: PanelSize = "wide") {
  setLanguage("de");
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  document.body.append(host);
  const went: [string, string][] = [];
  host.addEventListener("af-navigate", (e) => {
    went.push([(e as NavigateEvent).detail, (e as NavigateEvent).mode ?? "push"]);
  });
  return { store, host, went };
}

async function detail(host: HTMLElement, from: string | null, id = FRAME): Promise<AfFrameDetail> {
  const el = document.createElement("af-frame-detail") as AfFrameDetail;
  Object.assign(el, { deviceId: id, basePath: BASE, route: parseRoute(withFrom(`/frames/${id}`, from)) });
  host.append(el);
  await el.updateComplete;
  await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
  await vi.waitFor(() => expect((el as unknown as { album: { status: string } }).album.status).not.toBe("loading"));
  await el.updateComplete;
  return el;
}

const backLink = (el: AfFrameDetail): HTMLElement => el.shadowRoot!.querySelector<HTMLElement>("a.back")!;
const albumOf = async (el: AfFrameDetail): Promise<AfFrameAlbum> => {
  const album = el.shadowRoot!.querySelector("af-frame-album")!;
  await album.updateComplete;
  return album;
};
const cells = (album: AfFrameAlbum): HTMLElement[] => [...album.shadowRoot!.querySelectorAll<HTMLElement>(".cell")];

afterEach(() => {
  document.body.replaceChildren();
  setLanguage("de");
});

describe("the frame page goes back to where it was opened", () => {
  it("to the wall it was opened from, under the wall's name", async () => {
    const { store, host, went } = await rig();
    const place = store.state.places.find((p) => !p.default_name)!;
    const el = await detail(host, `/wall/${place.id}`);
    expect(backLink(el).textContent!.trim()).toBe(place.name);
    expect(backLink(el).getAttribute("href")).toBe(`${BASE}/wall/${place.id}`);
    backLink(el).click();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(went).toEqual([
      [`${BASE}/wall/${place.id}`, "back"],
      [`${BASE}/wall/${place.id}`, "back"],
    ]);
  });

  it("to the list from anywhere else", async () => {
    const { host, went } = await rig();
    const el = await detail(host, null);
    expect(backLink(el).textContent!.trim()).toBe("Rahmen");
    backLink(el).click();
    expect(went).toEqual([[`${BASE}/frames`, "back"]]);
  });

  it("switching frames keeps the wall", async () => {
    const { host } = await rig();
    const el = await detail(host, "/wall");
    const hrefs = [...el.shadowRoot!.querySelectorAll(".switcher a")].map((a) => a.getAttribute("href"));
    expect(hrefs.length).toBeGreaterThan(1);
    for (const href of hrefs) expect(href).toMatch(/\?from=%2Fwall$/);
  });

  it("the narrow toolbar's chevron says the wall and follows a new way back of the same frame", async () => {
    const backs: ToolbarBack[] = [];
    const onBack = (e: Event): number => backs.push((e as CustomEvent<ToolbarBack>).detail);
    window.addEventListener(TOOLBAR_BACK_EVENT, onBack);
    try {
      const { store, host } = await rig("narrow");
      const place = store.state.places.find((p) => !p.default_name)!;
      const el = await detail(host, `/wall/${place.id}`);
      expect(backs.at(-1)).toEqual({ title: "Sofa", href: `${BASE}/wall/${place.id}`, label: `Zurück zu ${place.name}` });
      el.route = parseRoute(`/frames/${FRAME}`);
      await el.updateComplete;
      expect(backs.at(-1)).toEqual({ title: "Sofa", href: `${BASE}/frames`, label: "Zu den Rahmen" });
    } finally {
      window.removeEventListener(TOOLBAR_BACK_EVENT, onBack);
    }
  });

  it("an unknown frame offers the same way back", async () => {
    const { host, went } = await rig();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    Object.assign(el, { deviceId: "gone", basePath: BASE, route: parseRoute("/frames/gone?from=/wall") });
    host.append(el);
    await el.updateComplete;
    el.shadowRoot!.querySelector<HTMLElement>("af-empty af-button")!.click();
    expect(went).toEqual([[`${BASE}/wall`, "back"]]);
  });
});

describe("what opens from the frame page comes back to it", () => {
  it("album pictures and the editor carry the frame with its own way back", async () => {
    const { store, host, went } = await rig();
    store.state = { ...store.state, frames: store.state.frames.map((f) => (f.info.device_id === FRAME ? { ...f, current_image_id: "img-0002" } : f)) };
    const el = await detail(host, "/wall");
    const here = withFrom(`/frames/${FRAME}`, "/wall");
    const links = cells(await albumOf(el)).filter((c) => c.hasAttribute("href"));
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(parseRoute(a.getAttribute("href")!.slice(BASE.length)).query.from).toBe(here);
    el.shadowRoot!.querySelector<HTMLElement>(".edit")!.click();
    expect(parseRoute(went[0]![0].slice(BASE.length)).query).toEqual({ for: FRAME, return: "frame", from: here });
  });

  it("the album strip shows a copy moved to the trash and back without asking the cloud again", async () => {
    const { store, host } = await rig();
    const el = await detail(host, null);
    const album = await albumOf(el);
    const ask = vi.spyOn(store.actions, "frameAlbum");
    const notes = (): number => album.shadowRoot!.querySelectorAll(".trash-note").length;
    const first = (): HTMLElement => cells(album)[0]!;
    const id = album.load.status === "ready" ? album.load.entries[0]!.image_id! : "";
    const before = album.shadowRoot!.querySelector<HTMLElement & { text: string }>(".trash-note")?.text;
    expect(first().classList.contains("trashed")).toBe(false);
    await store.actions.trashImages([id]);
    await album.updateComplete;
    expect(first().classList.contains("trashed")).toBe(true);
    expect(first().getAttribute("aria-label")).toContain("Papierkorb");
    expect(notes()).toBe(1);
    expect(album.shadowRoot!.querySelector<HTMLElement & { text: string }>(".trash-note")!.text).not.toBe(before);
    await store.actions.restoreImages([id]);
    await album.updateComplete;
    expect(first().classList.contains("trashed")).toBe(false);
    expect(album.shadowRoot!.querySelector<HTMLElement & { text: string }>(".trash-note")?.text).toBe(before);
    // deleted for good, told by another browser: the picture stays on the frame and has no page in the library
    store.applyEvent({ type: "library", change: "deleted", images: [{ id }] });
    await album.updateComplete;
    expect(first().hasAttribute("href")).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });

  it("only what the integration really moved counts as in the trash", async () => {
    const mock = createMockTransport({ delayScale: 0 });
    const store = new Store();
    await store.start({
      ...mock,
      call: (async (type: string, payload: unknown) => (type === "artframe_studio/library/trash" ? { trashed: ["img-0001"] } : mock.call(type as never, payload as never))) as never,
    });
    await store.actions.trashImages(["img-0001", "img-0002"]);
    expect(store.state.fates).toEqual({ "img-0001": "trashed" });
  });
});

describe("a frame opened from a wall", () => {
  it("carries the wall's address from the frame's sheet and from its menu", async () => {
    const { view, store } = await mountWall("default");
    const went: string[] = [];
    view.addEventListener("af-navigate", (e) => went.push((e as NavigateEvent).detail));
    const place = store.state.places.at(-1)!;
    view.route = parseRoute(`/wall/${place.id}`);
    await settleWall(view);
    const id = store.state.frames[0]!.info.device_id;
    const here = withFrom(`/frames/${id}`, `/wall/${place.id}`);
    (view as unknown as { onAction(e: Event): void }).onAction(new CustomEvent("wall-action", { detail: { action: "details", id } }));
    expect(went).toEqual([here]);
    (view as unknown as { selectedId: string }).selectedId = id;
    await settleWall(view);
    const sheet = view.shadowRoot!.querySelector("af-wall-frame-detail")!;
    await sheet.updateComplete;
    const link = [...sheet.shadowRoot!.querySelectorAll<HTMLElement>("af-button[href]")].at(-1)!;
    expect(link.getAttribute("href")).toBe(here);
    link.click();
    expect(went).toEqual([here, here]);
  });
});
