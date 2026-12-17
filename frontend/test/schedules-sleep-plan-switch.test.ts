// @vitest-environment happy-dom
// The switch of a sleep plan row: busy while the enable call runs, back and marked when it fails.
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { mount, q, qa, settle, toastTexts } from "./support/schedules-editor-mount";

const ENABLE = "artframe_studio/sleep/plan_enable";
type Switch = HTMLElement & { busy: boolean; error: boolean; checked: boolean };

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

/** Flip the first plan's switch the way a click does: the component toggles itself, then fires af-change. */
async function flip(view: LitElement, checked: boolean): Promise<Switch> {
  const section = q<LitElement>(view, "af-sleep-section")!;
  const sw = q<Switch>(qa(section, "af-sleep-plan-row")[0]!, "af-switch")!;
  sw.checked = checked;
  sw.dispatchEvent(new CustomEvent("af-change", { detail: checked }));
  await settle(view);
  await settle(section);
  return sw;
}

describe("sleep plan switch saving", () => {
  it("shows busy while the enable call runs and clears it after", async () => {
    let release = (): void => undefined;
    const until = new Promise<void>((resolve) => (release = resolve));
    const { view } = await mount("sleepnacht", { hold: { type: ENABLE, until } });
    const sw = await flip(view, false);
    expect(sw.busy).toBe(true);
    release();
    await settle(view);
    expect(sw.busy).toBe(false);
    expect(sw.error).toBe(false);
  });

  it("puts the switch back, marks it not saved and toasts when the call fails", async () => {
    const { view, store } = await mount("sleepnacht", { fail: [ENABLE] });
    const sw = await flip(view, false);
    expect(sw.checked).toBe(true);
    expect(sw.error).toBe(true);
    expect(sw.busy).toBe(false);
    expect(toastTexts(store)).toContain("Die Ruhezeit konnte nicht umgeschaltet werden.");
  });

  it("clears the not saved mark on the next flip", async () => {
    let calls = 0;
    const hold = { type: ENABLE, until: Promise.resolve() };
    const { view } = await mount("sleepnacht", { hold, failWhen: (type) => type === ENABLE && calls++ === 0 });
    const sw = await flip(view, false);
    expect(sw.error).toBe(true);
    let release = (): void => undefined;
    hold.until = new Promise<void>((resolve) => (release = resolve));
    await flip(view, false);
    expect([sw.error, sw.busy]).toEqual([false, true]);
    release();
    await settle(view);
    expect(sw.error).toBe(false);
  });
});
