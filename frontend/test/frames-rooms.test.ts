// @vitest-environment happy-dom
/** The Rahmen page as the house overview: floors, rooms, items, state word, one fact, library column. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import type { FixtureName } from "../src/data/fixtures";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { factOf, stateWord } from "../src/views/frames/logic";
import { frameState } from "../src/data/frame-state";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfFrameSettings } from "../src/views/frames/frame-settings";
import type { AfFrameUnit } from "../src/views/frames/frame-unit";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-settings";
import "../src/views/frames/frame-unit";
// @ts-expect-error plain ESM script without types
import { checkMeasured } from "../lab/gates/rooms.mjs";

interface Rig {
  store: Store;
  host: HTMLElement;
}

async function rig(fixture: FixtureName): Promise<Rig> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host };
}

const route = { section: "frames", params: [], path: "/frames", query: {} };

async function page(r: Rig, width = 1440): Promise<AfViewFrames> {
  const view = document.createElement("af-view-frames") as AfViewFrames;
  Object.assign(view, { route, basePath: "/af" });
  r.host.append(view);
  await view.updateComplete;
  (view as unknown as { measure(w: number): void }).measure(width);
  await view.updateComplete;
  return view;
}

const text = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const q = (v: AfViewFrames, sel: string): Element[] => [...v.shadowRoot!.querySelectorAll(sel)];

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("the house overview", () => {
  it("tidy house: floors in Home Assistant's order, rooms under them, frames by name", async () => {
    const v = await page(await rig("housetidy"));
    expect(q(v, ".floor-name").map((h) => text(h))).toEqual(["Obergeschoss", "Erdgeschoss"]);
    const floors = q(v, ".floor");
    expect(floors).toHaveLength(2);
    const roomsOf = (floor: Element): string[] => [...floor.querySelectorAll("h3.room-head")].map((h) => text(h));
    expect(roomsOf(floors[0]!)).toEqual(["Schlafzimmer", "Arbeitszimmer"]);
    expect(roomsOf(floors[1]!)).toEqual(["Wohnzimmer"]);
    // the unfloored room "Keller" holds no frame: no section
    const living = q(v, ".room").find((r) => text(r.querySelector(".room-head")) === "Wohnzimmer")!;
    expect([...living.querySelectorAll("af-frame-unit")].map((u) => (u as AfFrameUnit).deviceId)).toHaveLength(2);
  });

  it("an item opens as 'Name, Raum' (the long reference)", async () => {
    const r = await rig("housetidy");
    const v = await page(r);
    const unit = q(v, "af-frame-unit")[0] as AfFrameUnit;
    await unit.updateComplete;
    const label = unit.shadowRoot!.querySelector("a.hang")!.getAttribute("aria-label")!;
    expect(label).toMatch(/^(Bett, Schlafzimmer|Schreibtisch, Arbeitszimmer|Regal, Wohnzimmer|Sofa, Wohnzimmer) öffnen/);
  });

  it("without areas: one flat list, no headings, the note for an admin only", async () => {
    const r = await rig("housenone");
    r.store.state = { ...r.store.state, isAdmin: true };
    const v = await page(r);
    expect(q(v, ".floor-head, h3.room-head")).toHaveLength(0);
    expect(q(v, "af-frame-unit")).toHaveLength(4);
    expect(text(v.shadowRoot!.querySelector(".note"))).toContain("Räume kommen aus Home Assistant");
    r.store.state = { ...r.store.state, isAdmin: false };
    const member = await page(r);
    expect(member.shadowRoot!.querySelector(".note")).toBeNull();
  });

  it("with areas there is no note, also for an admin", async () => {
    const r = await rig("housetidy");
    r.store.state = { ...r.store.state, isAdmin: true };
    const v = await page(r);
    expect(v.shadowRoot!.querySelector(".note")).toBeNull();
  });

  it("mixed house: rooms without a floor and loose frames get their own sections", async () => {
    const v = await page(await rig("housemixed"));
    expect(q(v, ".floor-name").map((h) => text(h))).toEqual(["Erdgeschoss", "Ohne Etage", "Ohne Raum"]);
    expect(text(v.shadowRoot!.querySelector(".room-fact"))).toBe("In Home Assistant keinem Bereich zugeordnet");
  });

  it("the room's icon needs Home Assistant's ha-icon: without it only the name stands", async () => {
    const r = await rig("housetidy");
    const v = await page(r);
    expect(q(v, ".room-mark")).toHaveLength(0);
    customElements.define("ha-icon", class extends HTMLElement {});
    const v2 = await page(r);
    expect(q(v2, "ha-icon.room-mark").length).toBeGreaterThan(0);
  });
});

describe("library and widths", () => {
  it("a phone page has no library tray, a tablet a strip under the frames, from 900 px a column beside the board", async () => {
    const r = await rig("housetidy");
    const phone = await page(r, 390);
    expect(phone.shadowRoot!.querySelector("af-frames-tray")).toBeNull();
    const wide = await page(r, 1440);
    expect(wide.shadowRoot!.querySelector(".board.with-tray > af-frames-tray")?.getAttribute("layout")).toBe("side");
    expect(wide.hasAttribute("wide")).toBe(true);
    const mid = await page(r, 800);
    expect(mid.shadowRoot!.querySelector("af-frames-tray")?.getAttribute("layout")).toBe("strip");
    expect(mid.hasAttribute("wide")).toBe(false);
  });
});

describe("state word and one fact", () => {
  const entry = async (): Promise<{ r: Rig; f: FrameEntry }> => {
    const r = await rig("housetidy");
    return { r, f: r.store.state.frames[0] as FrameEntry };
  };
  const online = (f: FrameEntry, over: Partial<NonNullable<FrameEntry["status"]>> = {}): FrameEntry => ({ ...f, next_change: null, status: f.status && { ...f.status, online: true, ...over } });

  it("a frame that shows its picture has no state word; a failed last job names itself", async () => {
    const { f } = await entry();
    const e = online(f, { observed_at: new Date().toISOString() });
    const st = frameState({ entry: e, nowMs: Date.now() });
    expect(stateWord(st, false)).toBeNull();
    if (st.kind === "shown" || st.kind === "reported") expect(stateWord(st, true)?.text).toBe("Fehlgeschlagen");
  });

  it("offline gets the word and the waiting fact", async () => {
    const { f } = await entry();
    const e = { ...f, status: f.status && { ...f.status, online: false } } as FrameEntry;
    const st = frameState({ entry: e, nowMs: Date.now() });
    expect(stateWord(st, false)?.kind).toBe("offline");
    expect(factOf(e, Date.now())).toMatchObject({ kind: "waiting", text: "Neue Bilder erscheinen, sobald sich der Rahmen meldet." });
  });

  it("the fact by priority: offline, battery at 20 % or below, next change, stays", async () => {
    const { f } = await entry();
    const gen2 = { ...f, reported_may_lag: false, info: { ...f.info, capabilities: { ...f.info.capabilities, battery: "supported" } } } as FrameEntry;
    const now = Date.now();
    expect(factOf(online(gen2, { battery: 20 }), now).kind).toBe("battery");
    expect(factOf(online(gen2, { battery: 21 }), now).kind).toBe("stays");
    const next = { ...online(gen2, { battery: 21 }), next_change: { at: new Date(now + 3_600_000).toISOString(), title: "Natur" } } as FrameEntry;
    expect(factOf(next, now).kind).toBe("next");
    // the battery wins over the next change, offline wins over both
    expect(factOf({ ...next, status: { ...next.status!, battery: 14 } }, now).kind).toBe("battery");
    expect(factOf({ ...next, status: { ...next.status!, battery: 14, online: false } }, now).kind).toBe("waiting");
  });
});

describe("a registry change moves an item with a glide", () => {
  it("plays one animation for an item whose place changed with a new order, none when only the width changed", async () => {
    const r = await rig("housetidy");
    const v = await page(r);
    const [unit, other] = q(v, "af-frame-unit") as HTMLElement[];
    const rect = (top: number): DOMRect => ({ top, left: 0, width: 100, height: 60, right: 100, bottom: top + 60, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;
    const animate = vi.fn().mockReturnValue({ finished: Promise.resolve() });
    unit!.animate = animate as unknown as HTMLElement["animate"];
    other!.animate = vi.fn() as unknown as HTMLElement["animate"];
    const glide = (v as unknown as { glide(): void }).glide.bind(v);
    unit!.getBoundingClientRect = () => rect(100);
    glide();
    animate.mockClear();
    glide();
    expect(animate).not.toHaveBeenCalled();
    // a rename puts the item behind its neighbour: the order changed, the item glides there
    const [a, b] = [unit!.getAttribute("device-id")!, other!.getAttribute("device-id")!];
    other!.getBoundingClientRect = () => rect(100);
    other!.setAttribute("device-id", a);
    unit!.setAttribute("device-id", b);
    other!.animate = animate as unknown as HTMLElement["animate"];
    unit!.animate = vi.fn() as unknown as HTMLElement["animate"];
    other!.getBoundingClientRect = () => rect(160);
    glide();
    expect(animate).toHaveBeenCalledTimes(1);
  });
});

describe("frame settings: the room", () => {
  it("lists the areas by floor with 'Kein Raum' first and writes area_id", async () => {
    const r = await rig("housetidy");
    const el = document.createElement("af-frame-settings") as AfFrameSettings;
    Object.assign(el, { deviceId: r.store.state.frames[0]!.info.device_id, open: true });
    r.host.append(el);
    await el.updateComplete;
    const rows = [...el.shadowRoot!.querySelectorAll("af-list-item")];
    expect(text(rows[0])).toBe("Kein Raum");
    expect(rows.map((x) => text(x))).toContain("Wohnzimmer");
    expect(text(el.shadowRoot!.querySelector(".floor"))).toBe("Obergeschoss");
    expect(el.shadowRoot!.querySelector("af-field")?.getAttribute("helper")).toBe("Wird auch in Home Assistant geändert.");
  });

  it("offers no room list without areas", async () => {
    const r = await rig("housenone");
    const el = document.createElement("af-frame-settings") as AfFrameSettings;
    Object.assign(el, { deviceId: r.store.state.frames[0]!.info.device_id, open: true });
    r.host.append(el);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".rooms")).toBeNull();
  });
});

describe("frame detail: where it hangs and the lag toggle", () => {
  async function detailOf(r: Rig, f: FrameEntry): Promise<AfFrameDetail> {
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = f.info.device_id;
    r.host.append(el);
    await el.updateComplete;
    return el;
  }
  const where = async (fixture: FixtureName, index: number): Promise<string | null> => {
    const r = await rig(fixture);
    const el = await detailOf(r, r.store.state.frames[index] as FrameEntry);
    const p = el.shadowRoot!.querySelector(".where");
    return p ? text(p) : null;
  };

  it("names room, floor and label under the frame name", async () => {
    expect(await where("housetidy", 0)).toBe("Wohnzimmer, Erdgeschoss, Familie");
  });

  it("a room on a floor without a label reads 'Raum, Etage'", async () => {
    expect(await where("housetidy", 2)).toBe("Arbeitszimmer, Obergeschoss");
  });

  it("a room without a floor reads the room alone", async () => {
    expect(await where("housemixed", 1)).toBe("Gästezimmer");
  });

  it("a frame without a room, and a house without areas, show no line", async () => {
    expect(await where("housemixed", 2)).toBeNull();
    expect(await where("housenone", 0)).toBeNull();
  });
});

describe("rooms gate: the first-screen rule binds the tidy house only", () => {
  const kinds = async (fixture: FixtureName): Promise<string[]> =>
    q(await page(await rig(fixture)), ".floor").map((f) => f.getAttribute("data-kind") ?? "");

  it("the page marks every section with its kind, so the gate can tell tidy from mixed", async () => {
    expect((await kinds("housetidy")).every((k) => k === "floor")).toBe(true);
    expect(await kinds("housemixed")).toEqual(expect.arrayContaining(["nofloor", "noroom"]));
  });

  const phone = { w: 390, n: 4, last: 871, navTop: 779, tray: null, unnamed: 0 };
  it("a tidy page below the navigation fails, a mixed page of the same height does not", () => {
    expect(checkMeasured({ ...phone, tidy: true }).join()).toMatch(/below the bottom navigation/);
    expect(checkMeasured({ ...phone, tidy: false })).toEqual([]);
  });

  it("the tidy page above the navigation passes", () => {
    expect(checkMeasured({ ...phone, tidy: true, last: 776 })).toEqual([]);
  });
});
