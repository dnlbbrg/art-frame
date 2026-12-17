// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { AfTicket } from "../src/components/af-ticket";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setLanguage } from "../src/i18n";

const rule = (selector: string): string => {
  const css = (AfTicket.styles as unknown as Array<{ cssText: string }>).map((s) => s.cssText).join("\n");
  const m = css.match(new RegExp(`${selector.replace(/[.[\]()]/g, "\\$&")}\\s*\\{([^}]*)\\}`));
  return m?.[1] ?? "";
};

async function mount(title: string): Promise<AfTicket> {
  setLanguage("de");
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: new Store() });
  new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
  document.body.append(host);
  const el = document.createElement("af-ticket") as AfTicket;
  el.delivery = {
    id: "d1",
    device_id: "AA0000000001",
    image_id: "i1",
    variant_key: "v",
    priority: 0,
    phase: "preparing",
    created_at: new Date(Date.now() - 20_000).toISOString(),
    updated_at: new Date().toISOString(),
    source: "manual",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: title,
    image_thumb_url: null,
    image_avg_color: null,
  } as DeliveryEntry;
  host.append(el);
  await el.updateComplete;
  return el;
}

describe("ticket text", () => {
  it("renders the whole title for the word-boundary fit and a tabular elapsed figure", async () => {
    const el = await mount("Donaudampfschifffahrtsgesellschaftskapitän am Morgen");
    const root = el.shadowRoot!;
    expect(root.querySelector(".title")!.getAttribute("data-title")).toBe("Donaudampfschifffahrtsgesellschaftskapitän am Morgen");
    expect(root.querySelector(".time .figure")!.textContent).toMatch(/^seit /);
  });

  it("never breaks a title inside a word and keeps the figure at one tabular width", () => {
    const title = rule(".title");
    expect(title).toMatch(/overflow-wrap:\s*normal/);
    expect(title).toMatch(/hyphens:\s*manual/);
    const figure = rule(".figure");
    expect(figure).toMatch(/font-variant-numeric:\s*tabular-nums/);
    expect(figure).toMatch(/white-space:\s*nowrap/);
    expect(readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8")).toMatch(/--af-ticket-figure-min:\s*9ch/);
    expect(figure).toMatch(/min-width:\s*var\(--af-ticket-figure-min\)/);
  });

  it("drops the timer under the title on a narrow ticket", () => {
    const css = (AfTicket.styles as unknown as Array<{ cssText: string }>).map((x) => x.cssText).join("\n");
    expect(css).toMatch(/@container \(width < 480px\)\s*\{\s*[^@]*\.top\s*\{\s*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.time\s*\{[^}]*flex-basis:\s*100%/);
  });

  it("shows the taking-too-long line once: no-status leaves it out", async () => {
    const el = await mount("Weiße Rosen");
    el.delivery = { ...el.delivery, created_at: new Date(Date.now() - 3 * 3600_000).toISOString() };
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".usually.stuck")).not.toBeNull();
    el.noStatus = true;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".usually.stuck")).toBeNull();
  });
});
