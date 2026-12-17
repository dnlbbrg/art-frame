// @vitest-environment happy-dom
// A used up request budget is worded once: the banner counts the time down in words, the library card beside the
// frames only says the fact, and no send reason shows a clock figure in parentheses.
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfFramesTray } from "../src/views/frames/frames-tray";
import "../src/views/frames/frames-tray";

afterEach(() => {
  document.body.innerHTML = "";
  setLanguage("de");
});

describe("budget used up", () => {
  it.each([
    ["de", "Abrufbudget aufgebraucht. Senden geht ab 0:00 wieder."],
    ["en", "Request budget used up. Sending works again from 0:00."],
  ] as const)("%s: the library card says only the fact and stays on one sentence without a countdown", async (lang, expected) => {
    setLanguage(lang);
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
    vi.spyOn(store, "budgetExhausted").mockReturnValue(true);
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    document.body.append(host);
    const el = document.createElement("af-frames-tray") as AfFramesTray;
    el.setAttribute("base-path", "/af");
    host.append(el);
    for (let i = 0; i < 4; i += 1) await el.updateComplete;
    const hint = el.shadowRoot!.querySelector(".hint")!;
    expect(hint.textContent?.trim()).toBe(expected);
    expect(hint.textContent).not.toMatch(/\(| Std|\bh\b|hour|minute|Stunde|Minute/);
  });
});
