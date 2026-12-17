// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AfEmpty } from "../src/components/af-empty";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import { AfDayCurve } from "../src/views/schedules/usage-charts";
import "../src/views/schedules/schedules-view";

const NOW = Date.UTC(2026, 11, 10, 12);
const cssOf = (c: { styles?: unknown }): string =>
  [c.styles]
    .flat(4)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n");

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("empty schedules", () => {
  it("empty schedules and empty sleep times use the section tier under their own section heading", async () => {
    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, fixture: "schedNoneOffline", now: () => NOW }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    const view = document.createElement("af-view-schedules") as LitElement & { route?: unknown };
    view.route = parseRoute("/schedules");
    host.append(view);
    document.body.append(host);
    for (let i = 0; i < 6; i += 1) {
      await view.updateComplete;
      await new Promise((r) => setTimeout(r, 0));
    }
    const sched = view.shadowRoot!.querySelector(".none af-empty")!;
    expect(sched.getAttribute("tier")).toBe("section");
    // the same hierarchy as the empty Ruhezeiten: the section heading, then one sentence (the page header is "Diashows", it names the page)
    expect([...view.shadowRoot!.querySelectorAll(".none .sub-head h2")].map((h) => h.textContent!.trim())).toEqual(["Deine Diashows"]);
    expect(view.shadowRoot!.querySelector(".none .sub-head af-button")).toBeNull();
    const sleep = view.shadowRoot!.querySelector("af-sleep-section")!;
    const sleepEmpty = sleep.shadowRoot!.querySelector("af-empty");
    expect(sleepEmpty).not.toBeNull();
    expect(sleepEmpty!.getAttribute("tier")).toBe("section");
  });

  it("narrow af-empty keeps the statement rhythm: no object gap between headline and text", () => {
    const css = cssOf(AfEmpty);
    expect(css).toMatch(/:host\(\[size="narrow"\]\) \.group \{\s*align-items: stretch;\s*gap: 0;/);
    expect(css).toMatch(/:host\(\[size="narrow"\]\) \.object \{[^}]*margin-block: var\(--af-object-gap\)/);
  });

  it("the dimmed mid rule of the hourly chart does not dim its label", () => {
    const css = cssOf(AfDayCurve);
    const mid = css.match(/\.scale\.mid \{[^}]*\}/)![0];
    expect(mid).not.toMatch(/opacity/);
  });
});

describe("empty schedules narrow section tier", () => {
  it("stacks the section sentence and its actions at narrow", () => {
    expect(cssOf(AfEmpty)).toMatch(/:host\(\[tier="section"\]\[size="narrow"\]\) \.group \{[^}]*flex-direction: column/);
  });
});
