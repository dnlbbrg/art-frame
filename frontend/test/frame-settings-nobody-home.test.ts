// @vitest-environment happy-dom
/**
 * "Pausieren, wenn niemand zu Hause ist" in the frame settings: the switch with its busy and error states, the who line,
 * the sheet "Wer zählt?", the disabled state without a located person, the saved changes of the last 30 days, and the
 * words the Diashows list and the frame page use while it holds.
 */
import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { CommandMap, FrameSleep } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { ApiError, type Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import type { AfFrameSettings } from "../src/views/frames/frame-settings";
import "../src/views/frames/frame-settings";
import { showsNotices } from "../src/views/frames/shows-logic";
import { rowWhen, type WhenContext } from "../src/views/schedules/row-when";

const NOBODY = "artframe_studio/sleep/nobody_home";
const CANDIDATES = "artframe_studio/conditions/candidates";
const NOW = Date.UTC(2026, 11, 10, 12);
const A = "AA0000000001";
const B = "AA0000000002";
const ALEX = "person.alex";
const KIM = "person.kim";

type Switch = HTMLElement & { busy: boolean; error: boolean; checked: boolean; disabled: boolean; description: string };

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

const settle = async (el: { updateComplete: Promise<unknown> }, rounds = 8): Promise<void> => {
  for (let i = 0; i < rounds; i += 1) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};

async function sheet(opts: { refuse?: boolean; untracked?: boolean; hold?: Promise<void> } = {}) {
  setLanguage("de", "24");
  const mock = createMockTransport({ delayScale: 0, fixture: "slideshowTimes", now: () => NOW });
  const sent: Record<string, unknown>[] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      if (type === NOBODY) {
        sent.push(payload as Record<string, unknown>);
        if (opts.hold) await opts.hold;
        if (opts.refuse) throw new ApiError("refused", "timeout");
      }
      const answer = await mock.call(type as never, payload as never);
      if (type === CANDIDATES && opts.untracked) {
        const c = answer as CommandMap[typeof CANDIDATES]["res"];
        return { ...c, persons: c.persons.map((p) => ({ ...p, tracked: false })) };
      }
      return answer;
    }) as Transport["call"],
    subscribe: mock.subscribe,
  };
  const store = new Store({ now: () => NOW });
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  const el = document.createElement("af-frame-settings") as AfFrameSettings;
  Object.assign(el, { deviceId: A, open: true });
  host.append(el);
  await settle(el);
  const navigated: string[] = [];
  el.addEventListener("af-navigate", (e) => navigated.push((e as CustomEvent<string>).detail));
  return { el, store, sent, navigated };
}

const root = (el: AfFrameSettings): ShadowRoot => el.shadowRoot!;
const nobodySwitch = (el: AfFrameSettings): Switch => [...root(el).querySelectorAll<Switch>("af-switch")].find((s) => s.getAttribute("label") === "Pausieren, wenn niemand zu Hause ist")!;
const flip = (el: AfFrameSettings): void => (nobodySwitch(el).shadowRoot!.querySelector("button") as HTMLButtonElement).click();
const text = (el: Element | ShadowRoot): string => el.textContent?.replace(/\s+/g, " ").trim() ?? "";
const whoLine = (el: AfFrameSettings): string => text(root(el)).match(/Zählt: [^.]*\./)?.[0] ?? "";
const changeButton = (el: AfFrameSettings): HTMLElement => [...root(el).querySelectorAll<HTMLElement>("af-button")].find((b) => text(b) === "Ändern")!;
const whoSheet = (el: AfFrameSettings): LitElement => root(el).querySelector<LitElement>("af-who-counts")!;
const personRow = (el: AfFrameSettings, id: string): HTMLElement => whoSheet(el).shadowRoot!.querySelector<HTMLElement>(`af-list-item[data-id="${id}"]`)!;
const tap = (row: HTMLElement, checked: boolean): void => void row.dispatchEvent(new CustomEvent("af-toggle", { detail: { checked }, bubbles: true, composed: true }));

describe("pause when nobody is home in the frame settings", () => {
  it("switch adds and removes the frame", async () => {
    const { el, store, sent } = await sheet();
    expect(nobodySwitch(el).checked).toBe(false);
    flip(el);
    await settle(el);
    expect(sent).toEqual([{ device_ids: [A] }]);
    expect(store.state.sleep.nobody_home?.device_ids).toEqual([A]);
    expect(nobodySwitch(el).checked).toBe(true);
    await store.actions.setNobodyHome({ device_ids: [A, B] });
    sent.length = 0;
    flip(el);
    await settle(el);
    // the other frame stays covered
    expect(sent).toEqual([{ device_ids: [B] }]);
    expect(nobodySwitch(el).checked).toBe(false);
  });

  it("shows busy while the save runs and clears it after", async () => {
    let release = (): void => undefined;
    const { el } = await sheet({ hold: new Promise<void>((resolve) => (release = resolve)) });
    flip(el);
    await settle(el);
    expect([nobodySwitch(el).busy, nobodySwitch(el).checked]).toEqual([true, true]);
    release();
    await settle(el);
    expect([nobodySwitch(el).busy, nobodySwitch(el).error, nobodySwitch(el).checked]).toEqual([false, false, true]);
  });

  it("who line names all persons or the chosen ones", async () => {
    const { el, store } = await sheet();
    expect(whoLine(el)).toBe("");
    flip(el);
    await settle(el);
    expect(whoLine(el)).toBe("Zählt: alle Personen.");
    expect(changeButton(el)).toBeTruthy();
    await store.actions.setNobodyHome({ persons: [ALEX, KIM] });
    await settle(el);
    expect(whoLine(el)).toBe("Zählt: Alex und Kim.");
    await store.actions.setNobodyHome({ persons: [KIM] });
    await settle(el);
    expect(whoLine(el)).toBe("Zählt: Kim.");
  });

  it("disabled without a tracked person with the reason", async () => {
    const { el, store, navigated } = await sheet({ untracked: true });
    const sw = nobodySwitch(el);
    expect([sw.disabled, sw.description]).toEqual([true, "Home Assistant kennt noch keine Person mit Standort."]);
    const link = [...root(el).querySelectorAll<HTMLElement>("af-button")].find((b) => text(b) === "Personen in Home Assistant")!;
    expect(link.getAttribute("href")).toBe("/config/person");
    link.click();
    expect(navigated).toEqual(["/config/person"]);
    // a frame that already pauses can always be turned off
    await store.actions.setNobodyHome({ device_ids: [A] });
    await settle(el);
    expect(nobodySwitch(el).disabled).toBe(false);
  });

  it("who counts sheet saves on each tap", async () => {
    const { el, store, sent } = await sheet();
    flip(el);
    await settle(el);
    changeButton(el).click();
    await settle(el);
    const meta = (id: string): string => text(personRow(el, id).querySelector("[slot=meta]")!);
    expect([meta(ALEX), meta(KIM)]).toEqual(["zu Hause", "unterwegs"]);
    sent.length = 0;
    tap(personRow(el, KIM), true);
    await settle(el);
    tap(personRow(el, ALEX), true);
    await settle(el);
    expect(sent).toEqual([{ persons: [KIM] }, { persons: [KIM, ALEX] }]);
    expect(store.state.sleep.nobody_home?.persons).toEqual([KIM, ALEX]);
    tap(personRow(el, KIM), false);
    await settle(el);
    expect(sent.at(-1)).toEqual({ persons: [ALEX] });
    expect(whoLine(el)).toBe("Zählt: Alex.");
  });

  it("skipped line only with data", async () => {
    const { el } = await sheet();
    expect(text(root(el))).toContain("In den letzten 30 Tagen 12 Wechsel ausgelassen.");
    el.deviceId = B;
    await settle(el);
    expect(text(root(el))).not.toContain("Wechsel ausgelassen");
  });

  it("failed save shows the error and reverts", async () => {
    const { el, store } = await sheet({ refuse: true });
    flip(el);
    await vi.waitFor(() => expect(nobodySwitch(el).error).toBe(true));
    await settle(el);
    expect([nobodySwitch(el).checked, nobodySwitch(el).busy]).toEqual([false, false]);
    expect(root(el).querySelector("af-inline-error")?.getAttribute("message")).toMatch(/^Nicht gespeichert: /);
    expect(store.state.sleep.nobody_home?.device_ids ?? []).toEqual([]);
    // the next flip clears the mark while it runs
    flip(el);
    await settle(el);
    expect(nobodySwitch(el).error).toBe(true);
  });
});

describe("what a row and the frame page say while nobody is home", () => {
  const pausedOf = (device_id: string): FrameSleep => ({
    device_id,
    asleep: true,
    reasons: ["nobody_home"],
    plan_ids: [],
    until: null,
    skipped_7d: 0,
    planned_7d: 0,
    planned_7d_without_sleep: 0,
    dead_rotation_ids: [],
    battery: null,
  });

  it("list and frame page say until someone comes home", async () => {
    const { store } = await sheet();
    const state = store.state;
    const rotation = state.rotations.find((r) => r.name === "Kinderzimmer")!;
    const sleep = { ...state.sleep, frames: [...state.sleep.frames.filter((f) => f.device_id !== A), pausedOf(A)] };
    const ctx = { store: Object.create(store, { state: { value: { ...state, sleep } } }), now: new Date(NOW), names: { persons: {}, entities: {} } } as unknown as WhenContext;
    expect(rowWhen(ctx, rotation).text).toBe("bis jemand heimkommt");
    // the frame page of a frame whose one slideshow is Kinderzimmer
    const notices = showsNotices({
      shows: { kind: "own", rotation, replacesWalls: [] },
      albums: state.albums,
      entry: state.frames.find((f) => f.info.device_id === A)!,
      frameName: "",
      sleep: pausedOf(A),
      budgetExhausted: false,
      isAdmin: true,
      now: new Date(NOW),
      libraryTotal: 10,
      frameAlbumCount: null,
    });
    expect(notices.map((n) => n.text)).toEqual(["Niemand zu Hause. Der Rahmen pausiert, bis jemand heimkommt."]);
    setLanguage("en", "24");
    expect(rowWhen(ctx, rotation).text).toBe("until someone comes home");
  });
});
