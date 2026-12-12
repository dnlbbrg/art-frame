// @vitest-environment happy-dom
/** Frames: the "Akkus" section of a house where no frame has a forecast yet. */
import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import type { AfBatteryOverview } from "../src/views/frames/battery-overview";
import "../src/views/frames/battery-overview";

const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").replaceAll(" ", " ").trim();
const base = { reason: null, level: 50, days: null, low: null, high: null, capped: false, step: 1, window_days: 0, drop_points: 0 };
const row = (id: string, status: string, extra = {}) => ({ deviceId: id, name: id, gen: 2, level: 50, runtime: { ...base, status, ...extra } });

async function mount(rows: unknown[]): Promise<ShadowRoot> {
  setLanguage("de", "24");
  const section = document.createElement("af-battery-overview") as AfBatteryOverview;
  section.rows = rows as AfBatteryOverview["rows"];
  document.body.append(section);
  await section.updateComplete;
  return section.shadowRoot!;
}

afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

describe("Akkus without any forecast", () => {
  it("says the one shared reason once and draws no empty axis or tracks", async () => {
    const root = await mount([row("Eins", "no_history"), row("Zwei", "no_history"), row("Drei", "no_history")]);
    expect(text(root.querySelector(".summary"))).toBe("Noch keine Prognose. Sie beginnt, sobald Home Assistant die ersten Akkuwerte gespeichert hat.");
    expect(root.querySelector(".axis")).toBeNull();
    expect(root.querySelectorAll(".row .track")).toHaveLength(0);
    expect(root.querySelectorAll(".row .cap")).toHaveLength(0);
    expect(root.querySelectorAll("af-list-item")).toHaveLength(3);
  });

  it("keeps each row's reason when the reasons differ", async () => {
    const root = await mount([row("Eins", "no_history"), row("Zwei", "collecting", { missing_points: 3 })]);
    expect(text(root.querySelector(".summary"))).toBe("Noch für keinen Rahmen gibt es eine Prognose.");
    expect(root.querySelectorAll(".row .cap")).toHaveLength(2);
    expect(root.querySelector(".axis")).toBeNull();
  });

  it("keeps the axis and every track once one forecast is drawn", async () => {
    const root = await mount([row("Eins", "no_history"), row("Zwei", "lower_bound", { low: 60 })]);
    expect(root.querySelector(".axis")).toBeTruthy();
    expect(root.querySelectorAll(".row .track")).toHaveLength(2);
  });
});
