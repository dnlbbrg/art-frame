// @vitest-environment happy-dom
/**
 * Frames: the battery gain line of the sleep plans on the frame detail, and
 * what every item of the detail menu does when it is chosen (not only that it is listed).
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DeliveryEntry, FrameEntry, FrameSleep } from "../src/api/contract";
import type { FixtureName } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import { offers } from "../src/views/frames/logic";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frames-view";

const ENABLE = "artframe_studio/rotation/enable";
const COMMAND = "artframe_studio/frame/command";

interface Rig {
  store: Store;
  host: HTMLElement;
  calls: { type: string; payload: unknown }[];
}

async function rig(options: { failEnable?: boolean; failCommand?: boolean; fixture?: FixtureName } = {}): Promise<Rig> {
  const mock = createMockTransport({ delayScale: 0, fixture: options.fixture });
  const calls: Rig["calls"] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      calls.push({ type, payload });
      if (type === ENABLE && options.failEnable) throw new Error("refused");
      if (type === COMMAND && options.failCommand) throw new Error("refused");
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  return { store, host, calls };
}

async function detail(r: Rig, id: string): Promise<AfFrameDetail> {
  const el = document.createElement("af-frame-detail") as AfFrameDetail;
  el.deviceId = id;
  r.host.append(el);
  await el.updateComplete;
  await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
  await el.updateComplete;
  return el;
}

const menu = (el: AfFrameDetail): (HTMLElement & { items: { id: string; label: string }[] }) | null =>
  el.shadowRoot!.querySelector("af-menu") as (HTMLElement & { items: { id: string; label: string }[] }) | null;
const ids = (el: AfFrameDetail): string[] => (menu(el)?.items ?? []).map((i) => i.id);
/** Choose an item the way af-menu reports it, through the detail's own af-select listener. */
async function choose(el: AfFrameDetail, id: string): Promise<void> {
  menu(el)!.dispatchEvent(new CustomEvent("af-select", { detail: { id }, bubbles: true, composed: true }));
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
}
const state = (el: AfFrameDetail, key: string): unknown => (el as unknown as Record<string, unknown>)[key];
const frameWith = (r: Rig, el: (id: string) => Promise<AfFrameDetail>, item: string): Promise<{ id: string; el: AfFrameDetail } | null> =>
  r.store.state.frames.reduce<Promise<{ id: string; el: AfFrameDetail } | null>>(async (found, f) => {
    const hit = await found;
    if (hit) return hit;
    const d = await el(f.info.device_id);
    if (ids(d).includes(item)) return { id: f.info.device_id, el: d };
    d.remove();
    return null;
  }, Promise.resolve(null));

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("frame detail menu: every item does its job", () => {
  it("Vorübergehend zeigen opens the picker for a temporary show", async () => {
    const r = await rig();
    const hit = await frameWith(r, (id) => detail(r, id), "temporary");
    expect(hit).toBeTruthy();
    await choose(hit!.el, "temporary");
    expect(state(hit!.el, "pickerOpen")).toBe(true);
    expect(state(hit!.el, "pickerTemporary")).toBe(true);
    expect(hit!.el.shadowRoot!.querySelector("af-frame-picker")?.hasAttribute("temporary")).toBe(true);
  });

  it("pause and resume flip the frame's rotation through the backend and the label follows", async () => {
    const r = await rig();
    const hit = await frameWith(r, (id) => detail(r, id), "rotation");
    expect(hit).toBeTruthy();
    const before = menu(hit!.el)!.items.find((i) => i.id === "rotation")!.label;
    await choose(hit!.el, "rotation");
    const call = r.calls.find((c) => c.type === ENABLE);
    expect(call).toBeTruthy();
    const { rotation_id, enabled } = call!.payload as { rotation_id: string; enabled: boolean };
    expect(r.store.state.rotations.find((x) => x.id === rotation_id)?.enabled).toBe(enabled);
    await vi.waitFor(() => expect(menu(hit!.el)!.items.find((i) => i.id === "rotation")!.label).not.toBe(before));
    expect([before, menu(hit!.el)!.items.find((i) => i.id === "rotation")!.label].sort()).toEqual(["Diashow fortsetzen", "Diashow pausieren"].sort());
  });

  it("a refused pause says why in a red toast and keeps the rotation", async () => {
    const r = await rig({ failEnable: true });
    const hit = await frameWith(r, (id) => detail(r, id), "rotation");
    const before = structuredClone(r.store.state.rotations);
    await choose(hit!.el, "rotation");
    await vi.waitFor(() => expect(r.store.state.toasts.at(-1)?.tone).toBe("red"));
    expect(r.store.state.rotations).toEqual(before);
  });

  describe("Bearbeiten in the bottom bar", () => {
    const editButton = (el: AfFrameDetail): HTMLElement | null => el.shadowRoot!.querySelector(".control af-button.edit");
    const withImage = async (current: string | null, deliveries: DeliveryEntry[] = []): Promise<{ id: string; el: AfFrameDetail }> => {
      const r = await rig();
      const entry = r.store.state.frames[0]!;
      Object.assign(entry, { current_image_id: current });
      r.store.state.deliveries = deliveries.map((d) => ({ ...d, device_id: entry.info.device_id }));
      const el = await detail(r, entry.info.device_id);
      return { id: entry.info.device_id, el };
    };

    it("opens the studio for an app picture (no delivery) with the frame ticked, returning to the frame", async () => {
      const { id, el } = await withImage("app-copy");
      const btn = editButton(el);
      expect(btn?.textContent?.trim()).toBe("Bearbeiten");
      const nav = vi.fn();
      el.addEventListener("af-navigate", (e) => nav((e as CustomEvent<string>).detail));
      btn!.click();
      expect(nav).toHaveBeenCalledTimes(1);
      const href = nav.mock.calls[0]![0] as string;
      expect(href).toContain("/app-copy/studio?");
      const q = new URLSearchParams(href.split("?")[1]);
      expect(q.get("for")).toBe(id);
      expect(q.get("return")).toBe("frame");
      expect(q.has("tool")).toBe(false);
    });

    it("is absent when neither the frame nor a delivery names an image, and the menu has no crop entry", async () => {
      const { el } = await withImage(null);
      expect(editButton(el)).toBeNull();
      expect(ids(el)).not.toContain("crop");
    });
  });

  it("Herunterladen saves the shown picture under its title", async () => {
    const r = await rig();
    const hit = await frameWith(r, (id) => detail(r, id), "download");
    expect(hit).toBeTruthy();
    const entry = r.store.frame(hit!.id) as FrameEntry;
    const clicked: { href: string; download: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ href: this.getAttribute("href") ?? "", download: this.download });
    });
    await choose(hit!.el, "download");
    expect(clicked).toEqual([{ href: entry.current_url!, download: `${entry.current_title ?? entry.info.name}.jpg` }]);
  });

  it("Rahmeneinstellungen opens the settings sheet for admins and is missing for viewers", async () => {
    const r = await rig();
    const id = r.store.state.frames[0]!.info.device_id;
    const el = await detail(r, id);
    expect(ids(el)).toContain("settings");
    await choose(el, "settings");
    expect(state(el, "settingsOpen")).toBe(true);
    expect(el.shadowRoot!.querySelector("af-frame-settings")?.hasAttribute("open")).toBe(true);
    el.remove();
    r.store.state = { ...r.store.state, isAdmin: false };
    expect(ids(await detail(r, id))).not.toContain("settings");
  });
});

/** The battery of a frame that skips changes for its sleep plans (FrameSleep.battery as the backend sends it). */
function sleeping(id: string, battery: FrameSleep["battery"], skipped = 12): FrameSleep {
  return { device_id: id, asleep: false, reasons: [], plan_ids: ["night"], until: null, skipped_7d: skipped, planned_7d: 72, planned_7d_without_sleep: 84, dead_rotation_ids: [], battery };
}
const ESTIMATE: FrameSleep["battery"] = { status: "estimate", gain: { low_days: 7.95, high_days: null }, forecast_with: null, missing_days: 0, missing_points: 0, lower_bound_date: null };

describe("frame detail battery: the gain of the sleep plans", () => {
  async function batteryText(sleep: FrameSleep | null): Promise<string[] | null> {
    const r = await rig();
    const frame = r.store.state.frames.find((f) => typeof f.status?.battery === "number" && f.status.online !== false)!;
    const id = frame.info.device_id;
    if (sleep) r.store.state = { ...r.store.state, sleep: { ...r.store.state.sleep, frames: [{ ...sleep, device_id: id }] } };
    const el = await detail(r, id);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector("section.battery")).toBeTruthy());
    return [...el.shadowRoot!.querySelectorAll("section.battery > p.bat-small")].map((p) => p.textContent!.trim());
  }

  it("says how much longer the battery lasts when the frame skips changes", async () => {
    expect(await batteryText(sleeping("", ESTIMATE))).toContain("Damit reicht der Akku nach bisherigen Messungen mindestens 7 Tage länger.");
  });

  it("names what the forecast still needs while it collects", async () => {
    const lines = await batteryText(sleeping("", { status: "collecting", gain: null, forecast_with: null, missing_days: 1, missing_points: 2, lower_bound_date: null }));
    expect(lines).toContain("Für die Akkuprognose fehlen noch 1 Tag und 2 Prozentpunkte Verbrauch. Eine Ersparnis zeigt sie erst, wenn sie den Strom für Wechsel vom Ruheverbrauch trennen kann.");
  });

  it("says nothing about a gain when no change is skipped or no plan exists", async () => {
    const gain = /Ersparnis|länger|Verlängerung/;
    expect((await batteryText(sleeping("", ESTIMATE, 0)))!.some((l) => gain.test(l))).toBe(false);
    expect((await batteryText(null))!.some((l) => gain.test(l))).toBe(false);
  });
});

/** Change one frame of the store before the detail opens. */
function patchFrame(r: Rig, id: string, patch: (f: FrameEntry) => FrameEntry): void {
  r.store.state = { ...r.store.state, frames: r.store.state.frames.map((f) => (f.info.device_id === id ? patch(f) : f)) };
}
const commands = (r: Rig): unknown[] => r.calls.filter((c) => c.type === COMMAND).map((c) => c.payload);
const press = async (el: AfFrameDetail, button: Element | null | undefined): Promise<void> => {
  expect(button).toBeTruthy();
  (button as HTMLElement).click();
  await new Promise((ok) => setTimeout(ok, 0));
  await el.updateComplete;
};
const steppable = (r: Rig): FrameEntry => r.store.state.frames.find((f) => offers(f.info, "next_previous"))!;

describe("frame detail buttons send their command", () => {
  it("Erneut prüfen on the offline notice asks for the frame's status now", async () => {
    const r = await rig();
    const id = r.store.state.frames[0]!.info.device_id;
    patchFrame(r, id, (f) => ({ ...f, status: { ...f.status!, online: false } }));
    const el = await detail(r, id);
    expect(el.shadowRoot!.querySelectorAll('af-notice[tone="danger"][help="help.frame.offline"]')).toHaveLength(1);
    await press(el, el.shadowRoot!.querySelector('af-notice[tone="danger"] .recheck-btn'));
    expect(commands(r)).toEqual([{ device_id: id, command: "recheck" }]);
  });

  it("Erneut prüfen on the lag report of a Gen 1 sends the same recheck", async () => {
    const r = await rig();
    const id = r.store.state.frames.find((f) => f.status?.reported)!.info.device_id;
    patchFrame(r, id, (f) => ({ ...f, reported_may_lag: true, status: { ...f.status!, online: true } }));
    const el = await detail(r, id);
    expect(el.shadowRoot!.querySelectorAll('af-notice[tone="neutral"][help="help.frame.mayLag"]')).toHaveLength(1);
    await press(el, el.shadowRoot!.querySelector('af-notice[tone="neutral"] .recheck-btn'));
    expect(commands(r)).toEqual([{ device_id: id, command: "recheck" }]);
  });

  it("the control bar's previous and next step the frame's pictures", async () => {
    const r = await rig();
    const id = steppable(r).info.device_id;
    patchFrame(r, id, (f) => ({ ...f, status: { ...f.status!, online: true } }));
    const el = await detail(r, id);
    const bar = el.shadowRoot!.querySelector(".control")!;
    await press(el, bar.querySelector('af-icon-button[icon="previous"]'));
    await press(el, bar.querySelector('af-icon-button[icon="next"]'));
    expect(commands(r)).toEqual([
      { device_id: id, command: "previous" },
      { device_id: id, command: "next" },
    ]);
  });

  it("an offline frame's previous and next are disabled", async () => {
    const r = await rig();
    const id = steppable(r).info.device_id;
    patchFrame(r, id, (f) => ({ ...f, status: { ...f.status!, online: false } }));
    const el = await detail(r, id);
    const bar = el.shadowRoot!.querySelector(".control")!;
    expect(bar.querySelector('af-icon-button[icon="previous"]')!.hasAttribute("disabled")).toBe(true);
    expect(bar.querySelector('af-icon-button[icon="next"]')!.hasAttribute("disabled")).toBe(true);
  });

  it("Zurück on a temporary show restores the picture before it; a refused restore says why", async () => {
    for (const fail of [false, true]) {
      const r = await rig({ failCommand: fail });
      const id = r.store.state.frames[0]!.info.device_id;
      patchFrame(r, id, (f) => ({ ...f, temporary: { until: new Date(Date.now() + 3_600_000).toISOString(), restores_title: "Seerosen" } }));
      const el = await detail(r, id);
      const notice = el.shadowRoot!.querySelector<HTMLElement & { text: string }>("af-notice.temporary")!;
      expect(notice.text).toContain("Seerosen");
      await press(el, notice.querySelector("af-button"));
      expect(commands(r)).toEqual([{ device_id: id, command: "restore" }]);
      if (fail) await vi.waitFor(() => expect(r.store.state.toasts.at(-1)?.tone).toBe("red"));
      document.body.innerHTML = "";
    }
  });

  it("a schedule paused by a manual send shows its end and Jetzt fortsetzen ends the pause", async () => {
    const r = await rig();
    const id = r.store.state.frames[0]!.info.device_id;
    patchFrame(r, id, (f) => ({ ...f, temporary: null, schedule_paused: { until: new Date(Date.now() + 3_600_000).toISOString() } }));
    const el = await detail(r, id);
    const notice = el.shadowRoot!.querySelector<HTMLElement & { text: string }>("af-notice.schedule-paused")!;
    expect(notice.text).toMatch(/^Die Diashow pausiert bis \d{1,2}:\d{2}, weil du ein Bild von Hand gesendet hast\.$/);
    await press(el, notice.querySelector("af-button"));
    expect(commands(r)).toEqual([{ device_id: id, command: "resume_schedule" }]);
    document.body.innerHTML = "";
  });

  it("the jobs toggle is the page's one expand control: every running job sits behind af-disclosure", async () => {
    const r = await rig();
    const id = r.store.state.frames[0]!.info.device_id;
    const base = r.store.state.deliveries[0]!;
    const now = new Date().toISOString();
    const jobs: DeliveryEntry[] = ["uploading", "queued", "waiting"].map((phase, i) => ({
      ...base,
      id: `coverage-job-${i}`,
      device_id: id,
      phase: phase as DeliveryEntry["phase"],
      updated_at: now,
      created_at: now,
    }));
    r.store.state = { ...r.store.state, deliveries: [...jobs, ...r.store.state.deliveries.filter((d) => d.device_id !== id)] };
    const el = await detail(r, id);
    const shown = r.store.dockDeliveries().filter((d) => d.device_id === id).length;
    expect(shown).toBeGreaterThan(1);
    // no hand-built quiet button with a chevron next to the disclosures of the column
    expect(el.shadowRoot!.querySelector(".notices af-button.more")).toBeNull();
    const more = el.shadowRoot!.querySelector<HTMLElement & { open: boolean; heading: string; updateComplete: Promise<unknown> }>(".notices af-disclosure.more-jobs")!;
    expect(more).toBeTruthy();
    expect(el.shadowRoot!.querySelectorAll(".notices > af-ticket")).toHaveLength(1);
    expect(more.querySelectorAll("af-ticket")).toHaveLength(shown - 1);
    expect(more.heading).toContain(String(shown - 1));
    expect(more.open).toBe(false);
    await more.updateComplete;
    await press(el, more.shadowRoot!.querySelector("button"));
    expect(more.open).toBe(true);
    await press(el, more.shadowRoot!.querySelector("button"));
    expect(more.open).toBe(false);
  });

  it("the copy button under Gerätedaten copies the device id and says so", async () => {
    const r = await rig();
    const id = r.store.state.frames[0]!.info.device_id;
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const el = await detail(r, id);
    await press(el, el.shadowRoot!.querySelector('dd.id af-icon-button[icon="copy"]'));
    expect(writeText).toHaveBeenCalledWith(id);
    await vi.waitFor(() => expect(r.store.state.toasts.at(-1)).toMatchObject({ tone: "green" }));
    // no clipboard at all: a red toast instead of a false success
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true });
    document.execCommand = (() => false) as typeof document.execCommand;
    await press(el, el.shadowRoot!.querySelector('dd.id af-icon-button[icon="copy"]'));
    await vi.waitFor(() => expect(r.store.state.toasts.at(-1)).toMatchObject({ tone: "red" }));
  });
});

describe("the frame detail says when a small frame is drawn larger than the one scale (O1)", () => {
  // the note lives in Größe und Rahmen, not under the name (owner 2026-12-14)
  const NOTE = "In den Zeichnungen größer als im Maßstab der anderen Rahmen";
  const sizeText = (el: Element): string => el.shadowRoot!.querySelector("af-frame-physical")?.shadowRoot?.textContent ?? "";
  it("the detail of a 7.3 in next to a 31.5 in says it, the 31.5 in does not", async () => {
    const r = await rig({ fixture: "framescoverage" });
    const small = r.store.state.frames.find((f) => f.info.generation === 1 && f.info.size_class === "7.3")!;
    const big = r.store.state.frames.find((f) => f.info.generation === 1 && f.info.size_class === "31.5" && f.info.frame_color !== "other")!;
    const smallDetail = await detail(r, small.info.device_id);
    await (smallDetail.shadowRoot!.querySelector("af-frame-physical") as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(sizeText(smallDetail)).toContain(NOTE);
    expect(smallDetail.shadowRoot!.textContent).not.toContain(NOTE);
    document.body.innerHTML = "";
    const r2 = await rig({ fixture: "framescoverage" });
    const bigDetail = await detail(r2, big.info.device_id);
    await (bigDetail.shadowRoot!.querySelector("af-frame-physical") as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    expect(sizeText(bigDetail)).toContain("Außenmaß");
    expect(sizeText(bigDetail)).not.toContain(NOTE);
  });

  it("the list carries no scale note for a home of mixed sizes or of 13.3 in frames", async () => {
    const list = async (fixture: FixtureName): Promise<string> => {
      const r = await rig({ fixture });
      const el = document.createElement("af-view-frames");
      Object.assign(el, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
      r.host.append(el);
      for (let i = 0; i < 6; i += 1) {
        await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete;
        await new Promise((ok) => setTimeout(ok, 0));
      }
      const text = [...el.shadowRoot!.querySelectorAll(".head p.assumed")].map((p) => p.textContent!.trim()).join(" | ");
      document.body.innerHTML = "";
      return text;
    };
    expect(await list("framescoverage")).not.toContain("Kleine Rahmen");
    expect(await list("default")).not.toContain("Kleine Rahmen");
  });
});
