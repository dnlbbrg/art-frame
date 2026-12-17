// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { chooseOften, editorOf, mount, oftenOf } from "./support/schedules-editor-mount";
import { editor } from "./support/editor-direct";
import { q, qa, settle } from "./support/schedules-components";
import { answered, cards, rulesEditor } from "./support/schedules-editor-rules";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

const asks = (el: LitElement): boolean => (q<HTMLElement & { open: boolean }>(el, "af-confirm")?.open ?? false) === true;
const closes = (el: LitElement): number[] => {
  const seen: number[] = [];
  el.addEventListener("af-close", () => seen.push(1));
  return seen;
};
/** What Escape, the close button and the swipe do: the sheet's own close, which bubbles out of the editor like any `af-close`. */
const closeSheet = async (el: LitElement): Promise<void> => {
  q<HTMLElement>(q(el, "af-sheet")!, ".close")!.click();
  await settle(el);
};
/** What Escape and a tap on the scrim do on the discard question: the dialog's own close. */
const dismissQuestion = async (el: LitElement): Promise<void> => {
  q<HTMLElement>(q<HTMLElement>(q(el, "af-confirm")!, "af-dialog")!, ".scrim")!.click();
  await settle(el);
};
const change = async (el: LitElement): Promise<void> => {
  await chooseOften(el, 60);
  await settle(oftenOf(el));
};

describe("schedule editor, leaving", () => {
  it("escape with changes asks before closing", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await change(el);
    await closeSheet(el);
    expect(asks(el)).toBe(true);
    expect(q(el, "af-confirm")!.getAttribute("heading")).toBe("Änderungen verwerfen?");
    expect(q(el, "af-confirm")!.getAttribute("text")).toBe("Deine Änderungen an dieser Diashow gehen verloren.");
    expect(seen).toEqual([]);
  });

  it("escape without changes closes at once", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await closeSheet(el);
    expect(asks(el)).toBe(false);
    expect(seen).toEqual([1]);
  });

  it("cancel asks the same", async () => {
    const { el } = await editor();
    await change(el);
    qa<HTMLElement>(el, ".actions af-button")[0]!.click();
    await settle(el);
    expect(asks(el)).toBe(true);
  });

  it("keep editing keeps the draft", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await change(el);
    await closeSheet(el);
    await dismissQuestion(el);
    expect(asks(el)).toBe(false);
    expect((el as unknown as { draft: { interval_minutes: number } }).draft.interval_minutes).toBe(60);
    expect(seen).toEqual([]);
  });

  it("discard closes", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await change(el);
    await closeSheet(el);
    q(el, "af-confirm")!.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(el);
    expect(seen).toEqual([1]);
  });

  it("saved draft is clean", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await change(el);
    qa<HTMLElement>(el, "af-button[variant='primary']")[0]!.click();
    await settle(el);
    await closeSheet(el);
    expect(asks(el)).toBe(false);
    expect(seen).toEqual([1]);
  });

  it("escape on the question keeps the draft and does not close the editor", async () => {
    const { el } = await editor();
    const seen = closes(el);
    await change(el);
    await closeSheet(el);
    await dismissQuestion(el);
    expect(asks(el)).toBe(false);
    expect(seen).toEqual([]);
    expect(q<HTMLElement & { open: boolean }>(el, "af-sheet")!.open).toBe(true);
  });

  it("the page keeps the editor open until the discard is confirmed", async () => {
    const { view, navigated } = await mount("default", { path: "/schedules/rot-1" });
    const el = editorOf(view);
    await settle(el);
    await change(el);
    await closeSheet(el);
    expect(asks(el)).toBe(true);
    expect(navigated).toEqual([]);
    await dismissQuestion(el);
    expect(navigated).toEqual([]);
    await closeSheet(el);
    q(el, "af-confirm")!.dispatchEvent(new CustomEvent("af-confirm"));
    await settle(el);
    expect(navigated).toHaveLength(1);
  });

  it("an exception tapped in the month view counts as a change", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    const seen = closes(el);
    await answered(el);
    await closeSheet(el);
    expect(seen).toEqual([1]);
    const again = await rulesEditor("Kinderzimmer");
    const seenAgain = closes(again.el);
    await answered(again.el);
    q(cards(again.el)[0]!, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(again.el);
    q<HTMLElement>(q(cards(again.el)[0]!, "af-month")!, '[data-date="2026-12-20"]')!.click();
    await answered(again.el);
    await closeSheet(again.el);
    expect(asks(again.el)).toBe(true);
    expect(seenAgain).toEqual([]);
  });
});
