// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../../src/i18n";
import { countUnknown, factCount } from "../../src/views/library/fact-count";
import { mountLibrary, settle } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const LIST = "artframe_studio/library/list";

describe("the count of the library", () => {
  it("is unknown while the first page loads and when the load failed, never a false zero", () => {
    expect(countUnknown(0, true, false)).toBe(true);
    expect(countUnknown(0, false, true)).toBe(true);
    expect(countUnknown(0, false, false)).toBe(false);
    expect(countUnknown(3, true, false)).toBe(false);
  });

  it("reads in the chosen format", () => {
    expect(factCount("all", 4)).toBe("4 Bilder");
    expect(factCount("portrait", 1)).toBe("1 Bild im Hochformat");
  });

  const count = (view: HTMLElement): string => view.shadowRoot!.querySelector(".top .count")!.textContent!.trim();
  const fact = (view: HTMLElement): string => view.shadowRoot!.querySelector("af-page-header")?.getAttribute("fact") ?? "";

  it("says nothing on the phone toolbar while the first page loads", async () => {
    const rig = await mountLibrary("/library", { size: "narrow", call: (type, _p, next) => (type === LIST ? new Promise(() => undefined) : next()) });
    expect(count(rig.view)).toBe("");
  });

  it("says nothing on the phone toolbar and the wide header when the load failed", async () => {
    const fail = (type: string, _p: unknown, next: () => Promise<unknown>): Promise<unknown> => (type === LIST ? Promise.reject(new Error("socket closed")) : next());
    const phone = await mountLibrary("/library", { size: "narrow", call: fail });
    await settle(phone.view, 20);
    expect(count(phone.view)).toBe("");
    document.body.replaceChildren();
    const wide = await mountLibrary("/library", { call: fail });
    await settle(wide.view, 20);
    expect(fact(wide.view)).toBe("");
  });

  it("shows the count once the pictures are there", async () => {
    const rig = await mountLibrary("/library", { size: "narrow" });
    expect(count(rig.view)).toMatch(/^\d+ Bilder$/);
  });
});
