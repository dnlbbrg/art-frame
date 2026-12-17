// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { setLanguage } from "../src/i18n";
import { flatCss } from "./support/css-text";
import { q } from "./support/schedules-components";
import { settle } from "./support/schedules-components";
import { answered, cards, candidate, draftOf, focusChain, rulesEditor, when } from "./support/schedules-editor-rules";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const add = async (el: LitElement): Promise<void> => {
  q<HTMLElement>(when(el), 'af-button[icon="plus"]')!.click();
  await answered(el);
};
/** Which card of the section the cursor is in (-1: none) and what it is on inside it. */
const inCard = (el: LitElement): { index: number; on: string } => {
  const chain = focusChain();
  const index = cards(el).findIndex((c) => chain.includes(c));
  const last = chain.at(-1)!;
  return { index, on: last.matches("input") ? `field ${(chain.at(-2) as HTMLElement).getAttribute("accessible-name")}` : (last.className || last.tagName.toLowerCase()).toString() };
};
const section = (el: LitElement): LitElement => q<LitElement>(el, "af-schedule-conditions")!;

describe("schedule editor, scroll and focus", () => {
  it("added rule scrolls its head to the top and focuses abstand", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const scrolled: { on: Element; arg: unknown }[] = [];
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement, arg?: unknown) {
      scrolled.push({ on: this, arg });
    });
    await add(el);
    expect(cards(el)).toHaveLength(3);
    const fresh = cards(el)[2]!;
    expect(fresh.expanded).toBe(true);
    expect(scrolled).toEqual([{ on: fresh.shadowRoot!.querySelector(".head"), arg: { block: "start" } }]);
    expect(inCard(el)).toEqual({ index: 2, on: "field Abstand" });
  });

  it("opening a card by its head scrolls and focuses it too", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const scrolled: Element[] = [];
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement) {
      scrolled.push(this);
    });
    q(cards(el)[1]!, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(el);
    expect(cards(el).map((c) => c.expanded)).toEqual([false, true]);
    expect(scrolled).toEqual([q(cards(el)[1]!, ".head")]);
    expect(inCard(el)).toEqual({ index: 1, on: "field Abstand" });
  });

  it("removing a rule focuses the next head then the previous then immer", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    await add(el);
    expect(cards(el)).toHaveLength(3);
    const remove = async (at: number): Promise<void> => {
      q<HTMLElement>(cards(el)[at]!, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
      await answered(el);
      q<HTMLElement>(cards(el)[at]!, "af-button.remove")!.shadowRoot!.querySelector("button")!.click();
      await answered(el);
    };
    const ids = (): string[] => draftOf(el).rules.map((r) => r.id);
    expect(ids()).toEqual(["kim", "wed", "r1"]);
    await remove(1);
    expect(ids()).toEqual(["kim", "r1"]);
    expect(inCard(el)).toEqual({ index: 1, on: "row" });
    expect(cards(el)[1]!.rule.id).toBe("r1");
    await remove(1);
    expect(ids()).toEqual(["kim"]);
    expect(inCard(el)).toEqual({ index: 0, on: "row" });
    await remove(0);
    expect(ids()).toEqual([]);
    const chain = focusChain();
    expect(chain.some((c) => c.getAttribute("data-key") === "always")).toBe(true);
    expect(cards(el)).toHaveLength(0);
  });

  it("removing a condition focuses add condition", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => ({ persons: [candidate("person.a", "Anna")], switches: [] }) } });
    const menu = q(section(el), "af-menu.add-menu")!;
    menu.dispatchEvent(new CustomEvent("af-select", { detail: { id: "presence" } }));
    await answered(el);
    await settle(section(el));
    expect(draftOf(el).conditions).toHaveLength(1);
    q<HTMLElement>(section(el), ".card af-icon-button")!.click();
    await answered(el);
    await settle(section(el));
    expect(draftOf(el).conditions).toHaveLength(0);
    const trigger = q(section(el), "af-button.add")!;
    expect(focusChain()).toContain(trigger);
    expect(focusChain().at(-1)!.tagName).toBe("BUTTON");
  });

  it("removing one of two conditions brings the add button back with the cursor on it", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => ({ persons: [candidate("person.a", "Anna")], switches: [candidate("light.a", "Licht")] }) } });
    for (const kind of ["presence", "entity"]) {
      q(section(el), "af-menu.add-menu")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: kind } }));
      await answered(el);
      await settle(section(el));
    }
    expect(q(section(el), "af-button.add")).toBeNull();
    q<HTMLElement>(section(el), ".card af-icon-button")!.click();
    await answered(el);
    await settle(section(el));
    expect(draftOf(el).conditions!.map((c) => c.kind)).toEqual(["entity"]);
    expect(focusChain()).toContain(q(section(el), "af-button.add"));
  });

  it("an added condition card scrolls to the nearest edge", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => ({ persons: [], switches: [] }) } });
    const scrolled: { on: Element; arg: unknown }[] = [];
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement, arg?: unknown) {
      scrolled.push({ on: this, arg });
    });
    q(section(el), "af-menu.add-menu")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "presence" } }));
    await answered(el);
    await settle(section(el));
    expect(scrolled).toEqual([{ on: q(section(el), ".card"), arg: { block: "nearest" } }]);
  });

  it("wie die diashow returns focus to ändern", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const card = cards(el)[0]!;
    q(card, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(el);
    q(card, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "album-kinderzimmer" } }));
    await answered(el);
    expect(draftOf(el).rules[0]!.album_id).toBe("album-kinderzimmer");
    q(card, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "" } }));
    await answered(el);
    expect(draftOf(el).rules[0]!.album_id).toBe("");
    expect(focusChain()).toContain(q(card, "af-button.change"));
    expect(focusChain().at(-1)!.tagName).toBe("BUTTON");
  });

  it("the sheet body stops a scrolled to card clear of its edges, set by the editor and not by margins on the cards", () => {
    const editorCss = flatCss(readFileSync("src/views/schedules/editor-styles.ts", "utf8"));
    const host = /:host \{([^}]*)\}/.exec(editorCss)![1]!;
    expect(host).toContain("--af-sheet-scroll-pad-start: var(--af-space-4)");
    expect(host).toContain("--af-sheet-scroll-pad-end: var(--af-space-6)");
    // the body is the scroller (a slotted form cannot set its padding), and it reads both
    const sheetCss = flatCss(readFileSync("src/components/af-sheet-styles.ts", "utf8"));
    expect(/\.body \{([^}]*)\}/.exec(sheetCss)![1]).toContain("scroll-padding-block: var(--af-sheet-scroll-pad-start, 0) var(--af-sheet-scroll-pad-end, 0)");
    for (const file of ["editor-form-styles.ts", "rule-card-styles.ts", "editor-styles.ts"]) expect(readFileSync(`src/views/schedules/${file}`, "utf8"), file).not.toContain("scroll-margin");
  });
});
