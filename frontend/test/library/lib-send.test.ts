// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DeliveryEntry, FrameEntry, Home, ImageEntry } from "../../src/api/contract";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import type { LibSend } from "../../src/views/library/lib-send";
import { formatClock, setLanguage } from "../../src/i18n";
import "../../src/views/library/strings";

const NOW = Date.UTC(2026, 11, 10, 12);

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/lib-send");
});
afterEach(() => document.body.replaceChildren());

const frame = (id: string, name: string, online: boolean): FrameEntry =>
  ({
    info: { device_id: id, name, model: "m", generation: 1, firmware: null, capabilities: { upload: "supported" }, mounting: 0, mat_percent: 6, contain_background: "blur", size_class: "13.3", size_class_set: false, frame_color: "black", frame_color_set: false },
    status: { online, observed_at: "2026-12-10T09:00:00.000Z", reported: null } as unknown as FrameEntry["status"],
    current_url: null,
    avg_color: null,
    current_title: null,
    confirm_stats: null,
    next_change: null,
    temporary: null,
    poll_interval_s: 60,
  }) as FrameEntry;

const busyDelivery = (deviceId: string): DeliveryEntry =>
  ({ id: `d-${deviceId}`, device_id: deviceId, image_id: "x", phase: "uploading", updated_at: "2026-12-10T10:00:00.000Z" }) as DeliveryEntry;

async function mount(frames: FrameEntry[], deliveries: DeliveryEntry[], images = 1, size: PanelSize = "wide", fixture?: string): Promise<LibSend> {
  const store = new Store({ now: () => NOW });
  if (fixture) await store.start(createMockTransport({ delayScale: 0, fixture, now: () => NOW }));
  for (const f of frames) store.applyFrame(f);
  store.state.deliveries = deliveries;
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const send = document.createElement("lib-send") as LibSend;
  send.images = Array.from({ length: images }, (_, i) => ({ id: `img-${i + 1}`, title: "Eisberg", focal: [0.5, 0.5], width: 1200, height: 1600, thumb_url: "" }) as ImageEntry);
  host.append(send);
  document.body.append(host);
  send.open = true;
  await send.updateComplete;
  return send;
}
/** The chosen frames are static shared list items; the picker is af-frame-targets, the send action af-send-button. */
const items = (send: LibSend): HTMLElement[] => [...send.shadowRoot!.querySelectorAll<HTMLElement>("af-list-item")];
const text = (send: LibSend, selector: string): string[] => [...send.shadowRoot!.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? "");
const picker = (send: LibSend): HTMLElement & { selected: string[]; meta: (f: FrameEntry) => string; open: boolean; frames: FrameEntry[] } => send.shadowRoot!.querySelector("af-frame-targets") as never;
const sendButton = (send: LibSend): (HTMLElement & { targets: { id: string; name: string }[]; disabled: boolean; disabledReason: string }) | null => send.shadowRoot!.querySelector("af-send-button");
async function choose(send: LibSend, ids: string[]): Promise<void> {
  picker(send).dispatchEvent(new CustomEvent("af-change", { detail: ids }));
  await send.updateComplete;
}

describe("lib-send guide defects", () => {
  it("counts only the picked frames in the unset size note and stays quiet before a pick", async () => {
    const set = frame("b", "Flur", true);
    set.info.size_class_set = true;
    const send = await mount([frame("a", "Wohnzimmer", true), set, frame("c", "Büro", true)], []);
    expect(send.shadowRoot!.querySelector(".assumed")).toBeNull();
    await choose(send, ["a", "b"]);
    expect(text(send, ".assumed")[0]).toContain("Bei einem Rahmen");
  });

  it("marks its picker as the library context", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true)], []);
    expect(picker(send).getAttribute("context")).toBe("library");
  });
});

describe("lib-send crop words", () => {
  it("says Beschnitten on a row whose frame crops the picture with Füllen, and nothing with Einpassen", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([frame("a", "Büro", true), wide], []);
    await choose(send, ["a", "b"]);
    const meta = (): string[] => items(send).map((i) => i.querySelector(".note.cropped")?.textContent?.trim() ?? "");
    expect(meta()).toEqual(["", "Beschnitten"]);
    (send as unknown as { fit: string }).fit = "contain";
    await send.updateComplete;
    expect(meta()).toEqual(["", ""]);
    expect(send.shadowRoot!.querySelectorAll(".preview img.fit")).toHaveLength(2);
  });

  it("keeps a busy frame's own note and still says it crops", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([wide], [busyDelivery("b")]);
    await choose(send, ["b"]);
    expect(text(send, "af-list-item [slot=meta]")).toEqual(["Ersetzt den laufenden Auftrag", "Beschnitten"]);
  });
});

describe("lib-send through the shared target picker and send button", () => {
  it("offers every sendable frame in af-frame-targets and lists only the chosen ones", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true), frame("c", "Büro", true)], []);
    expect(picker(send).frames.map((f) => f.info.device_id).sort()).toEqual(["a", "b", "c"]);
    expect(items(send)).toHaveLength(0);
    await choose(send, ["b"]);
    expect(items(send).map((i) => i.querySelector("af-frame-label")?.getAttribute("device-id"))).toEqual(["b"]);
    expect(items(send).every((i) => i.hasAttribute("static"))).toBe(true);
  });

  it("sends through af-send-button named with its target, and asks for a frame before that", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], []);
    expect(sendButton(send)).toBeNull();
    expect(text(send, ".hint")).toContain("Wähle mindestens einen Rahmen.");
    const choosing = send.shadowRoot!.querySelector("af-button[variant=secondary]")!;
    expect(choosing.textContent?.trim()).toBe("Rahmen wählen");
    (choosing as HTMLElement).click();
    await send.updateComplete;
    expect(picker(send).open).toBe(true);
    await choose(send, ["a"]);
    const button = sendButton(send)!;
    expect(button.targets.map((x) => x.id)).toEqual(["a"]);
    expect(button.disabled).toBe(false);
    expect(send.shadowRoot!.querySelector("af-button[variant=primary]")).toBeNull();
  });

  it("opens the picker from the chevron door", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], []);
    await choose(send, ["a"]);
    sendButton(send)!.dispatchEvent(new CustomEvent("af-pick"));
    await send.updateComplete;
    expect(picker(send).open).toBe(true);
  });

  it("blocks the send with its reason when there are more pictures than chosen frames", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [], 2);
    await choose(send, ["a"]);
    expect(sendButton(send)!.disabled).toBe(true);
    expect(sendButton(send)!.disabledReason).toContain("nur 1 Rahmen gewählt");
  });
});

describe("lib-send frame rows", () => {
  it("says a send replaces the running job on a chosen busy frame", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [busyDelivery("a")]);
    expect(text(send, ".section-note")).toEqual([]);
    await choose(send, ["b"]);
    expect(text(send, "af-list-item .note")).toEqual([]);
    await choose(send, ["a", "b"]);
    expect(text(send, "af-list-item .note")).toEqual(["Ersetzt den laufenden Auftrag"]);
  });

  it("explains an offline frame with the queued copy, even while it is busy", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Schlafzimmer", false)], [busyDelivery("b")]);
    await choose(send, ["a", "b"]);
    expect(text(send, "af-list-item .note")).toEqual(["Wird nachgeholt, sobald er online ist."]);
  });

  it("says from the start when there are more pictures than frames", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [], 3);
    expect(text(send, ".hint")).toEqual([]);
    expect(text(send, ".problem")).toEqual(["3 Bilder, aber nur 2 Rahmen. Ein Rahmen zeigt jeweils ein Bild."]);
    expect(text(send, ".link")).toEqual(["Stattdessen als Diashow"]);
  });

  it("puts the footer helper on its own line on narrow", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true)], [], 1, "narrow");
    expect(send.shadowRoot!.querySelector(".grow")).toBeNull();
    await choose(send, []);
    expect(send.shadowRoot!.querySelector(".grow")!.classList.contains("alone")).toBe(true);
  });

  it("keeps an offline frame selectable so the send is queued for it", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Schlafzimmer", false)], []);
    await choose(send, ["b"]);
    expect(sendButton(send)!.targets.map((x) => x.id)).toEqual(["b"]);
  });

  it("has no row styles of its own: the shared list item carries the look", () => {
    const css = ([(customElements.get("lib-send") as unknown as { styles: unknown }).styles].flat(Infinity) as { cssText?: string }[]).map((c) => c.cssText ?? "").join("\n");
    expect(css).not.toMatch(/\.row\b/);
    expect(css).not.toMatch(/--af-selected-wash|--af-layer-hover/);
  });
});

describe("lib-send picker fit words", () => {
  it("says per frame how it shows the one picture with Füllen, before any frame is chosen", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([frame("a", "Büro", true), wide], []);
    expect(picker(send).selected).toEqual([]);
    const meta = (): string[] => picker(send).frames.map((f) => picker(send).meta(f));
    expect(meta()).toEqual(["Ganz zu sehen", "Beschnitten"]);
    (send as unknown as { fit: string }).fit = "contain";
    expect(meta()).toEqual(["", ""]);
  });

  it("has no fit word when several pictures pair with the frames", async () => {
    const send = await mount([frame("a", "Büro", true), frame("b", "Flur", true)], [], 2);
    expect(picker(send).frames.map((f) => picker(send).meta(f))).toEqual(["", ""]);
  });
});

describe("lib-send asleep targets", () => {
  it("names the wake time once, in the picker's meta line, from the store's sleep data, and says the image is sent anyway", async () => {
    const send = await mount([], [], 1, "wide", "sleepaway");
    const store = (send as unknown as { store: { value: Store } }).store.value;
    const asleep = store.state.sleep.frames.filter((f) => f.asleep && f.until);
    expect(asleep.length).toBeGreaterThan(0);
    const wake = formatClock(asleep[0]!.until!);
    const target = picker(send).frames.find((f) => f.info.device_id === asleep[0]!.device_id)!;
    // the fit word comes first (lib-send picker fit words), the wake time after it
    expect(picker(send).meta(target)).toMatch(new RegExp(`^(Ganz zu sehen|Fast ganz zu sehen|Beschnitten) · Ruht bis ${wake}\\. Das Bild wird trotzdem jetzt gesendet\\.$`));
    await choose(send, [target.info.device_id]);
    expect(send.shadowRoot!.querySelector(".sleep-note")).toBeNull();
    expect(sendButton(send)!.disabled).toBe(false);
  });

  it("has no wake line for an awake frame or an open hold without an end", async () => {
    const night = await mount([], [], 1, "wide", "sleepnacht");
    for (const f of picker(night).frames) expect(picker(night).meta(f)).not.toMatch(/Ruht/);
    const hold = await mount([], [], 1, "wide", "sleepautomation");
    for (const f of picker(hold).frames) expect(picker(hold).meta(f)).not.toMatch(/Ruht/);
  });
});

describe("lib-send groups by room", () => {
  const inRoom = (f: FrameEntry, area: string | null): FrameEntry => ({ ...f, info: { ...f.info, area_id: area } }) as FrameEntry;
  const home: Home = {
    floors: [{ floor_id: "og", name: "Obergeschoss", level: 1 }],
    areas: [
      { area_id: "wz", name: "Wohnzimmer", floor_id: "og", labels: [] },
      { area_id: "bu", name: "Büro", floor_id: "og", labels: [] },
    ],
    labels: [],
  } as unknown as Home;

  it("lists the chosen frames in house order (rooms first, loose frames last) and hands the picker the home", async () => {
    const send = await mount([], []);
    const store = (send as unknown as { store: { value: Store } }).store.value;
    for (const f of [inRoom(frame("c", "Links", true), "bu"), inRoom(frame("a", "Sofa", true), "wz"), inRoom(frame("b", "Flur", true), null)]) store.applyFrame(f);
    store.state.home = home;
    send.requestUpdate();
    await send.updateComplete;
    await choose(send, ["b", "c", "a"]);
    expect(items(send).map((i) => i.querySelector("af-frame-label")?.getAttribute("device-id"))).toEqual(["a", "c", "b"]);
    expect((picker(send) as unknown as { home: Home }).home.areas).toHaveLength(2);
  });
});
