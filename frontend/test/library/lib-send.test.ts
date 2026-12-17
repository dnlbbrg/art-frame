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
    info: {
      device_id: id,
      name,
      model: "m",
      generation: 1,
      firmware: null,
      capabilities: { upload: "supported" },
      mounting: 0,
      mat_percent: 6,
      contain_background: "blur",
      size_class: "13.3",
      size_class_set: false,
      frame_color: "black",
      frame_color_set: false,
    },
    status: { online, observed_at: "2026-12-10T09:00:00.000Z", reported: null } as unknown as FrameEntry["status"],
    current_url: null,
    avg_color: null,
    current_title: null,
    confirm_stats: null,
    next_change: null,
    temporary: null,
    poll_interval_s: 60,
  }) as FrameEntry;

const busyDelivery = (deviceId: string): DeliveryEntry => ({ id: `d-${deviceId}`, device_id: deviceId, image_id: "x", phase: "uploading", updated_at: "2026-12-10T10:00:00.000Z" }) as DeliveryEntry;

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
/** Every sendable frame is one checkbox row (a shared list item); the send action is the one primary button. */
const items = (send: LibSend): HTMLElement[] => [...send.shadowRoot!.querySelectorAll<HTMLElement>("af-list-item")];
const text = (send: LibSend, selector: string): string[] => [...send.shadowRoot!.querySelectorAll(selector)].map((n) => n.textContent?.trim() ?? "");
const ids = (send: LibSend): (string | null)[] => items(send).map((i) => i.getAttribute("data-id"));
const metas = (send: LibSend): string[] => items(send).map((i) => i.querySelector("[slot=meta]")?.textContent?.trim() ?? "");
const checked = (send: LibSend): (string | null)[] =>
  items(send)
    .filter((i) => i.hasAttribute("checked"))
    .map((i) => i.getAttribute("data-id"));
const sendButton = (send: LibSend): HTMLElement & { disabled: boolean; disabledReason: string } => send.shadowRoot!.querySelector("af-button[variant=primary]") as never;
async function choose(send: LibSend, picked: string[]): Promise<void> {
  (send as unknown as { picked: string[] }).picked = picked;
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
});

describe("lib-send crop words", () => {
  it("says Beschnitten on a row whose frame crops the picture with Füllen, and Ganz zu sehen with Einpassen", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([frame("a", "Büro", true), wide], []);
    await choose(send, ["a", "b"]);
    expect(metas(send)).toEqual(["Ganz zu sehen", "Beschnitten"]);
    (send as unknown as { fit: string }).fit = "contain";
    await send.updateComplete;
    expect(metas(send)).toEqual(["Ganz zu sehen", "Ganz zu sehen"]);
    expect(send.shadowRoot!.querySelectorAll(".lead img.fit")).toHaveLength(2);
  });

  it("joins a busy frame's note to its fit word", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([wide], [busyDelivery("b")]);
    expect(metas(send)).toEqual(["Beschnitten · Ersetzt den laufenden Auftrag"]);
  });
});

describe("lib-send frame rows", () => {
  it("offers every sendable frame as a row and checks the chosen ones", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true), frame("c", "Büro", true)], []);
    expect(ids(send)).toEqual(["c", "b", "a"]);
    expect(checked(send)).toEqual([]);
    await choose(send, ["b"]);
    expect(checked(send)).toEqual(["b"]);
  });

  it("asks for a frame before sending and names the frame on the button after", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], []);
    expect(text(send, ".hint")).toContain("Wähle mindestens einen Rahmen.");
    expect(sendButton(send).textContent?.trim()).toBe("Senden");
    expect(sendButton(send).disabled).toBe(true);
    await choose(send, ["a"]);
    expect(sendButton(send).textContent?.trim()).toBe("An Wohnzimmer senden");
    expect(sendButton(send).disabled).toBe(false);
  });

  it("blocks the send with its reason when there are more pictures than chosen frames", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [], 2);
    await choose(send, ["a"]);
    expect(sendButton(send).disabled).toBe(true);
    expect(sendButton(send).disabledReason).toContain("nur 1 Rahmen gewählt");
  });

  it("says a send replaces the running job on a busy frame", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [busyDelivery("a")]);
    expect(metas(send)).toEqual(["Ganz zu sehen", "Ganz zu sehen · Ersetzt den laufenden Auftrag"]);
  });

  it("explains an offline frame with the queued copy, even while it is busy", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Schlafzimmer", false)], [busyDelivery("b")]);
    expect(metas(send)).toEqual(["Ganz zu sehen · Wird nachgeholt, sobald er online ist.", "Ganz zu sehen"]);
  });

  it("says from the start when there are more pictures than frames", async () => {
    const send = await mount([frame("a", "Wohnzimmer", true), frame("b", "Flur", true)], [], 3);
    expect(text(send, ".hint").filter((x) => x.startsWith("Wähle"))).toEqual([]);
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
    expect(sendButton(send).textContent?.trim()).toBe("An Schlafzimmer senden");
    expect(sendButton(send).disabled).toBe(false);
  });

  it("has no row styles of its own: the shared list item carries the look", () => {
    const css = ([(customElements.get("lib-send") as unknown as { styles: unknown }).styles].flat(Infinity) as { cssText?: string }[]).map((c) => c.cssText ?? "").join("\n");
    expect(css).not.toMatch(/\.row\b/);
    expect(css).not.toMatch(/--af-selected-wash|--af-layer-hover/);
  });
});

describe("lib-send fit words before a choice", () => {
  it("says per frame how it shows the one picture with Füllen, before any frame is chosen", async () => {
    const wide = { ...frame("b", "Flur", true), info: { ...frame("b", "Flur", true).info, mounting: 90 } } as FrameEntry;
    const send = await mount([frame("a", "Büro", true), wide], []);
    expect(checked(send)).toEqual([]);
    expect(metas(send)).toEqual(["Ganz zu sehen", "Beschnitten"]);
  });

  it("has no fit word when several pictures pair with the frames and none is chosen", async () => {
    const send = await mount([frame("a", "Büro", true), frame("b", "Flur", true)], [], 2);
    expect(metas(send)).toEqual(["", ""]);
  });
});

describe("lib-send asleep targets", () => {
  it("names the wake time once, in the row's meta line, from the store's sleep data, and says the image is sent anyway", async () => {
    const send = await mount([], [], 1, "wide", "sleepaway");
    const store = (send as unknown as { store: { value: Store } }).store.value;
    const asleep = store.state.sleep.frames.filter((f) => f.asleep && f.until);
    expect(asleep.length).toBeGreaterThan(0);
    const wake = formatClock(asleep[0]!.until!);
    const row = items(send).find((i) => i.getAttribute("data-id") === asleep[0]!.device_id)!;
    expect(row.querySelector("[slot=meta]")!.textContent!.trim()).toMatch(new RegExp(`^(Ganz zu sehen|Fast ganz zu sehen|Beschnitten) · Ruht bis ${wake}\\. Das Bild wird trotzdem jetzt gesendet\\.`));
    await choose(send, [asleep[0]!.device_id]);
    expect(sendButton(send).disabled).toBe(false);
  });

  it("has no wake line for an awake frame or an open hold without an end", async () => {
    const night = await mount([], [], 1, "wide", "sleepnacht");
    expect(metas(night).join("\n")).not.toMatch(/Ruht/);
    const hold = await mount([], [], 1, "wide", "sleepautomation");
    expect(metas(hold).join("\n")).not.toMatch(/Ruht/);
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

  it("lists the frames in house order (rooms first, loose frames last) under a small room name", async () => {
    const send = await mount([], []);
    const store = (send as unknown as { store: { value: Store } }).store.value;
    for (const f of [inRoom(frame("c", "Links", true), "bu"), inRoom(frame("a", "Sofa", true), "wz"), inRoom(frame("b", "Flur", true), null)]) store.applyFrame(f);
    store.state.home = home;
    send.requestUpdate();
    await send.updateComplete;
    expect(ids(send)).toEqual(["a", "c", "b"]);
    expect(text(send, ".room")).toEqual(["Wohnzimmer", "Büro"]);
  });
});
