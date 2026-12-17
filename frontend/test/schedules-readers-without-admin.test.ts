// @vitest-environment happy-dom
// Readers without admin rights on the schedules and sleep sections.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { LitElement } from "lit";
import { setLanguage } from "../src/i18n";
import { APPLIED, button, isOpen, mount, q, qa, settle, text, wait } from "./support/schedules-sleep-mount";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

describe("readers without admin rights", () => {
  it("an editor route opens no editor and writes nothing, a row click selects instead of navigating", async () => {
    for (const path of ["/schedules/rot-1", "/schedules/new"]) {
      const m = await mount("schedulesCoverageNonAdmin", { path });
      expect(q(m.view, "af-schedule-editor")).toBeNull();
      expect(m.sent.filter((s) => s.type.startsWith("artframe_studio/rotation/"))).toEqual([]);
      const row = q(m.view, ".row af-list-item.main")!;
      q(row, "button")!.click();
      await settle(m.view);
      expect(m.navigated).toEqual([]);
      expect(q(m.view, "af-schedule-editor")).toBeNull();
      document.body.innerHTML = "";
    }
  });

  it("a sleep plan row is read only: no sheet, no switch, no add, no away and no fix button", async () => {
    const m = await mount("schedulesCoverageSleepNonAdmin");
    const rows = qa(m.section, "af-sleep-plan-row");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      await settle(row as unknown as LitElement);
      expect(q(row, "af-switch")).toBeNull();
      expect(q(q(row, "af-list-item")!, "button")).toBeNull();
      expect(qa(row, "af-button")).toHaveLength(0);
    }
    // the warning stays readable
    expect(rows.some((r) => /nie ein Bild/.test(text(r)))).toBe(true);
    expect(button(m.section, "Ruhezeit anlegen")).toBeUndefined();
    expect(button(m.section, "Einschalten")).toBeUndefined();
    expect(text(m.section)).not.toContain("Abwesend");
    // even an edit request from a row opens no sheet: plan_upsert and plan_preview need admin
    rows[0]!.dispatchEvent(new CustomEvent("af-edit"));
    await settle(m.section);
    const ed = q<LitElement>(m.section, "af-sleep-editor")!;
    await settle(ed);
    expect(isOpen(ed)).toBe(false);
    await wait(APPLIED);
    expect(m.sent.filter((s) => s.type.startsWith("artframe_studio/sleep/plan_"))).toEqual([]);
  });

  it("Z14: an open hold offers Aufwecken to a reader too, the backend lets users wake", async () => {
    const m = await mount("schedulesCoverageHoldNonAdmin");
    const wake = button(m.section, "Aufwecken");
    expect(wake).toBeDefined();
    wake!.click();
    await settle(m.section);
    expect(m.sent.filter((s) => s.type === "artframe_studio/sleep/wake")).toHaveLength(1);
  });
});
