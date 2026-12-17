// @vitest-environment happy-dom
// The structure a screen reader walks: tablists hold tabs, list items sit in lists, one main landmark, one heading per page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import "../src/components/af-segmented-nav";
import "../src/views/schedules/sleep-plan-row";
import { studioMarkup } from "../src/editor/engine";
import { setLanguage } from "../src/i18n";
import { mountLibrary } from "./support/library-rig";
import "../src/views/library/strings";

const src = (p: string): string => readFileSync(join(__dirname, "../src", p), "utf8");
type El = HTMLElement & { updateComplete: Promise<unknown>; [key: string]: unknown };

async function make(tag: string, props: Record<string, unknown>): Promise<El> {
  const el = document.createElement(tag) as El;
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

beforeAll(async () => {
  setLanguage("de", "24");
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  await import("../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

describe("structure a screen reader walks", () => {
  it("the tablist of the place tabs holds tabs only, the slotted button after them is outside it", async () => {
    const el = await make("af-segmented-nav", {
      mode: "tabs",
      label: "Orte",
      value: "a",
      items: [
        { id: "a", label: "Büro", href: "" },
        { id: "b", label: "Flur", href: "" },
      ],
    });
    const list = el.shadowRoot!.querySelector("[role=tablist]")!;
    expect([...list.children].every((c) => c.getAttribute("role") === "tab")).toBe(true);
    expect(list.getAttribute("aria-label")).toBe("Orte");
    expect(el.shadowRoot!.querySelector("nav")!.getAttribute("role")).toBe("none");
    expect(list.contains(el.shadowRoot!.querySelector("slot"))).toBe(false);
  });

  it("a sleep plan row is one list item with its gap and warning lines inside it", async () => {
    const el = await make("af-sleep-plan-row", { name: "Nachts", sentence: "jeden Tag", status: "Aktiv", warning: { text: "Zu lang", fix: null } });
    expect(el.getAttribute("role")).toBe("listitem");
    expect(el.shadowRoot!.querySelector(".row")!.hasAttribute("role")).toBe(false);
    expect(el.shadowRoot!.querySelector(".extra [role=alert]")).not.toBeNull();
  });

  it("a list item inside a radiogroup is no list item", () => {
    const view = src("views/onboarding/onboarding-view.ts");
    for (const block of view.split(/<ul[^>]*role="radiogroup"[^>]*>/).slice(1)) {
      const body = block.slice(0, block.indexOf("</ul>"));
      const items = body.match(/<li\b[^>]*>/g) ?? [];
      expect(items.length).toBeGreaterThan(0);
      for (const li of items) expect(li).toContain('role="none"');
    }
  });

  it("the image studio is a region of the panel, not a second main landmark", () => {
    expect(studioMarkup()).not.toContain("<main");
    expect(studioMarkup()).toMatch(/<section id="app"/);
  });

  it("the library on a phone keeps a heading of its own while the toolbar title is hidden from a screen reader", async () => {
    const { view } = await mountLibrary("/library", { size: "narrow" });
    const h1 = view.shadowRoot!.querySelector("h1");
    expect(h1?.textContent).toBe("Bibliothek");
    expect(h1?.classList.contains("sr-only")).toBe(true);
  });
});
