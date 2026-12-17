// @vitest-environment happy-dom
// The switch of a slideshow row: busy while the enable call runs, back and marked when it fails.
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { mount, qa, settle, toastTexts } from "./support/schedules-editor-mount";

const ENABLE = "artframe_studio/rotation/enable";
type Switch = HTMLElement & { busy: boolean; error: boolean; checked: boolean };

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

/** Flip the first row's switch the way a click does: the component toggles itself, then fires af-change. */
async function flip(view: LitElement, checked: boolean): Promise<Switch> {
  const sw = qa<Switch>(view, ".row af-switch")[0]!;
  sw.checked = checked;
  sw.dispatchEvent(new CustomEvent("af-change", { detail: checked }));
  await settle(view);
  return sw;
}

describe("slideshow switch saving", () => {
  it("shows busy while the enable call runs and clears it after", async () => {
    let release = (): void => undefined;
    const until = new Promise<void>((resolve) => (release = resolve));
    const { view } = await mount("default", { hold: { type: ENABLE, until } });
    const sw = await flip(view, false);
    expect(sw.busy).toBe(true);
    release();
    await settle(view);
    expect(sw.busy).toBe(false);
    expect(sw.error).toBe(false);
  });

  it("puts the switch back, marks it not saved and toasts when the call fails", async () => {
    const { view, store } = await mount("default", { fail: [ENABLE] });
    const sw = await flip(view, false);
    expect(sw.checked).toBe(true);
    expect(sw.error).toBe(true);
    expect(sw.busy).toBe(false);
    expect(toastTexts(store)).toContain("Die Diashow konnte nicht umgeschaltet werden.");
  });

  it("clears the not saved mark on the next flip", async () => {
    let calls = 0;
    const hold = { type: ENABLE, until: Promise.resolve() };
    const { view } = await mount("default", { hold, failWhen: (type) => type === ENABLE && calls++ === 0 });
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
