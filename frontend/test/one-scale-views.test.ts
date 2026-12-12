// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import type { AfFrame } from "../src/components/af-frame";
import type { FixtureName } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { PROGRESS_KEY } from "../src/views/onboarding/logic";
import type { AfObFrameSetup } from "../src/views/onboarding/ob-frame-setup";
import type { AfObJourney } from "../src/views/onboarding/ob-journey";
import { frameLook, geometryOf, homeLongest, MIN_SLOT_SHARE } from "../src/data/frame-specs";
import "../src/views/onboarding/onboarding-view";
import "../src/views/schedules/settings-view";
import "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";
import "../src/views/wall/wall-view";

// Setup, the onboarding send targets and Settings draw every frame on the one scale of the view
// Px per outer mm is the same for every frame, set by the longest frame.

beforeAll(() => setLanguage("de"));
afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

async function rig(fixture: FixtureName): Promise<{ store: Store; host: HTMLElement }> {
  const store = new Store();
  await store.start(createMockTransport({ fixture, delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  document.body.append(host);
  return { store, host };
}

const settle = async (el: Element): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    await (el as LitElement).updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};

/** Drawn width in px (af-frame sets it on its .frame when a scale is given). */
const drawnW = (f: AfFrame): number => Number.parseFloat(f.shadowRoot!.querySelector<HTMLElement>(".frame")!.style.width);

/** Drawn px per outer mm of each frame. */
async function pxPerMm(frames: AfFrame[]): Promise<number[]> {
  await Promise.all(frames.map((f) => f.updateComplete));
  return frames.map((f) => drawnW(f) / f.geometry.w);
}

function expectOneScale(scales: number[], slotPx: number, longestMm: number): void {
  expect(scales.length).toBeGreaterThan(1);
  for (const s of scales) expect(s).toBeCloseTo(slotPx / longestMm, 2);
}

/** A list or switcher: the one scale, but no frame's long side under MIN_SLOT_SHARE of the slot. */
async function expectSlotScale(frames: AfFrame[], slotPx: number, longestMm: number): Promise<void> {
  expect(frames.length).toBeGreaterThan(1);
  await Promise.all(frames.map((f) => f.updateComplete));
  for (const f of frames) {
    const own = Math.max(f.geometry.w, f.geometry.h);
    const perMm = drawnW(f) / f.geometry.w;
    // never under the one scale, never past the slot, the long side readable
    expect(perMm).toBeGreaterThanOrEqual(slotPx / longestMm - 1e-3);
    expect(perMm * own).toBeLessThanOrEqual(slotPx + 0.01);
    expect(perMm * own).toBeGreaterThanOrEqual(slotPx * MIN_SLOT_SHARE - 0.01);
  }
  // and the drawn long sides keep the order of the real ones
  const long = (f: AfFrame): [number, number] => [Math.max(f.geometry.w, f.geometry.h), (drawnW(f) * Math.max(f.geometry.w, f.geometry.h)) / f.geometry.w];
  for (const a of frames) for (const b of frames) if (long(a)[0] < long(b)[0]) expect(long(a)[1]).toBeLessThanOrEqual(long(b)[1] + 0.01);
}

describe("setup cards draw every frame on one scale", () => {
  async function cards(fixture: FixtureName): Promise<{ store: Store; cards: AfObFrameSetup[] }> {
    const { store, host } = await rig(fixture);
    const cards = store.state.frames.map((f) => {
      const el = document.createElement("af-ob-frame-setup") as AfObFrameSetup;
      el.entry = structuredClone(f) as FrameEntry;
      host.append(el);
      return el;
    });
    await Promise.all(cards.map(settle));
    return { store, cards };
  }
  const frameOf = (card: AfObFrameSetup): AfFrame => card.shadowRoot!.querySelector("af-frame")!;

  it("a 13.3 Gen 1 and a 13.3 Gen 2 keep 410 : 335", async () => {
    const { cards: all } = await cards("default");
    const frames = all.map(frameOf);
    expectOneScale(await pxPerMm(frames), 168, 410);
    // the long side in px, whichever way each frame hangs
    const long = (f: AfFrame): number => (drawnW(f) * Math.max(f.geometry.w, f.geometry.h)) / f.geometry.w;
    const g1 = frames.find((f) => f.gen === 1)!;
    const g2 = frames.find((f) => f.gen === 2)!;
    expect(long(g1)).toBeCloseTo(168, 1);
    expect(long(g1) / long(g2)).toBeCloseTo(410 / 335, 2);
  });

  it("mixed sizes share the scale of the longest frame", async () => {
    const { cards: all } = await cards("mixed");
    expectOneScale(await pxPerMm(all.map(frameOf)), 168, 910);
  });

  it("a size chosen on a card changes the drawn size", async () => {
    const { cards: all } = await cards("default");
    const card = all.find((c) => c.entry.info.generation === 2)!;
    const before = drawnW(frameOf(card));
    card.entry = { ...card.entry, info: { ...card.entry.info, size_class: "7.1", size_class_set: true } };
    await settle(card);
    await frameOf(card).updateComplete;
    const after = drawnW(frameOf(card));
    expect(after / before).toBeCloseTo(frameOf(card).orientation === "landscape" ? 208 / 335 : 172 / 267, 2);
  });

  it("sets no fixed width on the card's frame", () => {
    const css = (customElements.get("af-ob-frame-setup") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
    expect(css).not.toMatch(/\.turn[^{]*\{[^}]*\bwidth:/);
  });
});

describe("the onboarding send targets draw every frame on one scale, none under the readable minimum", () => {
  it.each([
    ["default", 410],
    ["mixed", 910],
  ] as const)("%s", async (fixture, longest) => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ step: "image", done: [], later: false, finished: false }));
    const { host } = await rig(fixture);
    const el = document.createElement("af-view-onboarding");
    host.append(el);
    await settle(el);
    const frames = [...(el.shadowRoot?.querySelectorAll<AfFrame>(".targets af-frame") ?? [])];
    await expectSlotScale(frames, 28, longest);
  });
});

describe("Settings draws every frame on one scale, none under the readable minimum", () => {
  it.each([
    ["default", 410],
    ["mixed", 910],
  ] as const)("%s", async (fixture, longest) => {
    const { host } = await rig(fixture);
    const el = document.createElement("af-view-settings");
    host.append(el);
    await settle(el);
    const rows = [...(el.shadowRoot?.querySelectorAll<AfFrame>(".frame-row af-frame") ?? [])];
    await expectSlotScale(rows, 40, longest);
    const perFrame = [...(el.shadowRoot?.querySelectorAll<AfFrame>(".pf af-frame") ?? [])];
    if (perFrame.length) await expectSlotScale(perFrame, 24, longest);
  });
});

describe("the first run's journey draws its frame on the home's scale", () => {
  it.each([
    ["default", 410],
    ["mixed", 910],
  ] as const)("%s: the stage sizes the frame by its own width over the home's longest frame", async (fixture, longest) => {
    const { store, host } = await rig(fixture);
    for (const frame of store.state.frames) {
      const el = document.createElement("af-ob-journey") as AfObJourney;
      el.delivery = { ...store.state.deliveries[0]!, device_id: frame.info.device_id, phase: "uploading" };
      el.frame = frame;
      el.longest = homeLongest(store.state.frames);
      host.append(el);
      await el.updateComplete;
      const stage = el.shadowRoot!.querySelector<HTMLElement>(".stage")!;
      expect(stage.style.getPropertyValue("--_w")).toBe(String(geometryOf(frameLook(frame.info)).w));
      expect(stage.style.getPropertyValue("--_l")).toBe(String(longest));
    }
  });

  it("sets no fixed width on the frame, only the shared slot", () => {
    const css = (customElements.get("af-ob-journey") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
    expect(css).not.toMatch(/(^|[}\s,])af-frame(\[[^\]]*\])?\s*\{[^}]*\bwidth:/);
    expect(css).toMatch(/--af-frame-w:\s*calc\([^;]*var\(--_w\)\s*\/\s*var\(--_l\)\)/);
  });

  it("the onboarding view passes the home's longest frame to the journey", async () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ step: "image", done: [], later: false, finished: false }));
    const { store, host } = await rig("mixed");
    const el = document.createElement("af-view-onboarding");
    host.append(el);
    await settle(el);
    (el as unknown as { deliveryId: string }).deliveryId = store.state.deliveries[0]?.id ?? store.dockDeliveries()[0]!.id;
    await settle(el);
    const journey = el.shadowRoot!.querySelector<AfObJourney>("af-ob-journey")!;
    expect(journey.longest).toBe(910);
  });
});

describe("the Rahmen page with no frames draws no real frame colour", () => {
  it("draws no af-frame at all on the empty page (no empty frame as decoration)", async () => {
    const { host } = await rig("empty");
    const el = document.createElement("af-view-frames");
    host.append(el);
    await settle(el);
    expect(el.shadowRoot!.querySelector("af-frame")).toBeNull();
    expect(el.shadowRoot!.querySelector("af-empty")).not.toBeNull();
  });
});

describe("switcher and list cards keep every frame readable", () => {
  it("the detail page's frame switcher: no frame a dot next to a 31.5 in", async () => {
    const { store, host } = await rig("mixed");
    const el = document.createElement("af-frame-detail");
    Object.assign(el, { deviceId: store.state.frames[1]!.info.device_id, basePath: "/af" });
    host.append(el);
    await settle(el);
    await expectSlotScale([...el.shadowRoot!.querySelectorAll<AfFrame>(".switcher af-frame")], 36, 910);
  });
});
