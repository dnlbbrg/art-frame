// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry, SleepEntityIds, SleepPlan } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";
import "../src/views/schedules/sleep-automation";
import type { AfSleepAutomation } from "../src/views/schedules/sleep-automation";

beforeAll(() => setLanguage("de", "24"));

const settle = async (el: LitElement): Promise<void> => {
  for (let i = 0; i < 3; i++) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
};
const codes = (el: Element): string[] => [...el.shadowRoot!.querySelectorAll("code")].map((c) => (c.textContent ?? "").replace(/\s+/g, ""));

const frames: FrameEntry[] = buildFixture("default", Date.UTC(2026, 11, 10, 12)).bootstrap.frames;
const plan = { id: "night", name: "Nachts" } as SleepPlan;

async function sheet(load: () => Promise<SleepEntityIds>): Promise<AfSleepAutomation> {
  const el = document.createElement("af-sleep-automation");
  el.frames = frames;
  el.plans = [plan];
  el.copy = () => undefined;
  el.load = load;
  el.open = true;
  document.body.append(el);
  await settle(el);
  return el;
}

describe("sleep automation sheet", () => {
  it("shows the ids the registry holds, in the server's language, not the panel's", async () => {
    const first = frames[0]!.info.device_id;
    const el = await sheet(async () => ({
      home: "switch.art_frame_studio_sleep_mode",
      plans: { night: "switch.art_frame_studio_sleep_time_nights" },
      frames: { [first]: { sleep: "switch.hallway_sleep_mode", asleep: "binary_sensor.hallway_asleep" } },
    }));
    expect(codes(el)).toEqual([
      "switch.art_frame_studio_sleep_mode",
      "switch.art_frame_studio_sleep_time_nights",
      "switch.hallway_sleep_mode",
      "binary_sensor.hallway_asleep",
      "artframe_studio.sleep",
      "artframe_studio.wake",
    ]);
    expect(el.shadowRoot!.querySelector("pre")!.textContent).toContain("entity_id: switch.art_frame_studio_sleep_mode");
    el.remove();
  });

  it("leaves out what the registry does not hold instead of guessing it", async () => {
    const el = await sheet(async () => ({ home: null, plans: {}, frames: {} }));
    expect(codes(el)).toEqual(["artframe_studio.sleep", "artframe_studio.wake"]);
    expect(el.shadowRoot!.textContent).toContain("Home Assistant hat die Schalter noch nicht angelegt.");
    // no home switch, no example that would name one
    expect(el.shadowRoot!.querySelector("pre")).toBeNull();
    el.remove();
  });

  it("says so when the ids cannot be read", async () => {
    const el = await sheet(() => Promise.reject(new Error("offline")));
    expect(el.shadowRoot!.textContent).toContain("Home Assistant hat die Schalter noch nicht angelegt.");
    el.remove();
  });

  it("asks the registry again each time it opens", async () => {
    let calls = 0;
    const el = await sheet(async () => {
      calls++;
      return { home: null, plans: {}, frames: {} };
    });
    el.open = false;
    await settle(el);
    el.open = true;
    await settle(el);
    expect(calls).toBe(2);
    el.remove();
  });
});
