// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { render } from "lit";
import { setLanguage } from "../src/i18n";
import { ArtframeStudioPanel } from "../src/app-shell";
import type { HassLike } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { view } from "./helpers/onboarding-rig";
import "../src/components/af-empty";
import "../src/components/af-help";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

const mount = async (tier: string): Promise<HTMLElement> => {
  const empty = document.createElement("af-empty");
  empty.setAttribute("tier", tier);
  empty.setAttribute("headline", "Headline");
  empty.setAttribute("text", "Nachts ruht der Rahmen und spart Akku.");
  empty.innerHTML = `<af-help slot="help" text topic="help.schedules.suggestion"></af-help>`;
  document.body.append(empty);
  await (empty as unknown as { updateComplete: Promise<boolean> }).updateComplete;
  // happy-dom does not fire slotchange: the browser does it once the link is assigned
  empty.shadowRoot!.querySelector("slot[name=help]")!.dispatchEvent(new Event("slotchange"));
  await (empty as unknown as { updateComplete: Promise<boolean> }).updateComplete;
  return empty;
};

describe("guide link inline after its sentence", () => {
  it("a page empty state puts the link slot inside the text paragraph, not in the actions row", async () => {
    const empty = await mount("page");
    const slot = empty.shadowRoot!.querySelector<HTMLSlotElement>("slot[name=help]")!;
    expect(slot.parentElement?.matches("p.text")).toBe(true);
    expect(slot.closest(".actions")).toBeNull();
    // a space separates the last word from the link
    expect(empty.shadowRoot!.querySelector("p.text")!.textContent).toMatch(/Akku\. \S*$/);
    expect(slot.assignedElements()[0]?.localName).toBe("af-help");
  });

  it("a section empty state puts it behind the headline in one sentence block, outside the h2", async () => {
    const empty = await mount("section");
    const slot = empty.shadowRoot!.querySelector<HTMLSlotElement>("slot[name=help]")!;
    expect(slot.parentElement?.matches(".sentence")).toBe(true);
    const h2 = empty.shadowRoot!.querySelector("h2")!;
    expect(h2.contains(slot)).toBe(false);
    expect(h2.textContent?.trim()).toBe("Headline");
  });

  it("with causes the link follows the list, not the colon-terminated lead-in", async () => {
    const empty = document.createElement("af-empty") as HTMLElement & { causes: string[]; updateComplete: Promise<boolean> };
    empty.setAttribute("headline", "Headline");
    empty.setAttribute("text", "Prüfe in der App:");
    empty.causes = ["Eins", "Zwei"];
    empty.innerHTML = `<af-help slot="help" text topic="help.setup.noFrames"></af-help>`;
    document.body.append(empty);
    await empty.updateComplete;
    empty.shadowRoot!.querySelector("slot[name=help]")!.dispatchEvent(new Event("slotchange"));
    await empty.updateComplete;
    const root = empty.shadowRoot!;
    expect(root.querySelector("p.text")!.querySelector("slot")).toBeNull();
    expect(root.querySelectorAll("slot[name=help]").length).toBe(1);
    const closing = root.querySelector("p.closing")!;
    expect(closing.querySelector("slot[name=help]")).not.toBeNull();
    expect(root.querySelector("ol")!.nextElementSibling).toBe(closing);
  });

  it("the text link keeps its visible words, accessible name, new tab and external mark", async () => {
    const help = document.createElement("af-help");
    help.setAttribute("text", "");
    document.body.append(help);
    await (help as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    const a = help.shadowRoot!.querySelector("a")!;
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.textContent).toContain("Mehr dazu");
    expect(a.querySelector(".sr-only")?.textContent).toContain(",");
    expect(a.querySelector("af-icon[name=external]")).not.toBeNull();
  });

  it("the rendered text link is inline and computes the size, weight, line height and family of its sentence", async () => {
    // an odd type no rule in af-help could hit by chance; the lab gate lab/gates/help-inline.mjs measures it in the real views
    const sentence = document.createElement("p");
    sentence.style.cssText = "font: 600 23px/31px Probe";
    sentence.innerHTML = `Nachts ruht der Rahmen und spart Akku. <af-help text topic="help.schedules"></af-help>`;
    document.body.append(sentence);
    const help = sentence.querySelector("af-help")!;
    await (help as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    const a = help.shadowRoot!.querySelector("a")!;
    const type = (el: Element) => {
      const s = getComputedStyle(el);
      return [s.fontSize, s.fontWeight, s.lineHeight, s.fontFamily];
    };
    expect(type(sentence)).toEqual(["23px", "600", "31px", "Probe"]);
    for (const el of [help, a, a.querySelector(".label")!]) expect(type(el), el.localName).toEqual(type(sentence));
    expect(getComputedStyle(help).display).toBe("inline");
    expect(getComputedStyle(a).display).toBe("inline");
  });

  it("the whole label and the icon are one nowrap unit, so the label never splits and the icon never wraps alone", async () => {
    const help = document.createElement("af-help");
    help.setAttribute("text", "");
    document.body.append(help);
    await (help as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    const label = help.shadowRoot!.querySelector<HTMLElement>("a span.label")!;
    expect(label.textContent).toBe("Mehr dazu");
    expect(label.querySelector("af-icon[name=external]")).not.toBeNull();
    expect(getComputedStyle(label).whiteSpace).toBe("nowrap");
    // the label follows a change of the host's text
    help.textContent = "Neu gesagt";
    await new Promise((r) => setTimeout(r, 0));
    await (help as unknown as { updateComplete: Promise<boolean> }).updateComplete;
    expect(help.shadowRoot!.querySelector("span.label")!.textContent).toBe("Neu gesagt");
  });

  it("the onboarding docs links follow their sentence inline in a paragraph, never a block of their own", async () => {
    for (const step of ["frames", "walls", "automation", "done"] as const) {
      const el = await view("firstrun", step);
      const links = [...el.shadowRoot!.querySelectorAll("af-help[text]")];
      expect(links.length, step).toBeGreaterThan(0);
      for (const help of links) {
        // display is measured in Chromium by lab/gates/help-inline.mjs: happy-dom lets the view's own :host rule reach nested hosts
        const p = help.parentElement!;
        expect(p.localName, step).toBe("p");
        expect(help.hasAttribute("class"), step).toBe(false);
        // the link is the paragraph's last child, after the words of its own sentence (the lead, the examples' text)
        expect(p.lastElementChild, step).toBe(help);
        const before = (p.textContent ?? "").replace(help.textContent ?? "", "").trim();
        expect(before, step).toMatch(/\.$/);
      }
      el.remove();
    }
  });

  it("the shell's failed and not set up statements hand every text guide link to the help slot", async () => {
    for (const [fixture, admin] of [
      ["failed", true],
      ["notsetup", true],
      ["notsetup", false],
    ] as const) {
      const panel = new ArtframeStudioPanel();
      panel.hass = { user: { is_admin: admin } } as unknown as HassLike;
      await panel.store.start(createMockTransport({ delayScale: 0, fixture }));
      const box = document.createElement("div");
      document.body.append(box);
      const content = (panel as unknown as { renderContent(r: unknown): unknown }).renderContent({ section: "frames", params: [] });
      render(content as never, box);
      const links = [...box.querySelectorAll("af-empty > af-help[text]")];
      expect(links.length, `${fixture} admin=${admin}`).toBe(1);
      for (const help of links) expect(help.getAttribute("slot"), `${fixture} admin=${admin}`).toBe("help");
      box.remove();
    }
  });

  it("no view slots a text guide link into the actions row, and slot=help only lives inside an af-empty or an af-page-header or is handed to one", () => {
    const dir = join(__dirname, "../src");
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith(".ts") && !f.endsWith("-styles.ts") && (f.startsWith("views") || f === "app-shell.ts"));
    expect(files).toContain("app-shell.ts");
    for (const f of files) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const m of src.matchAll(/<af-empty[\s\S]*?<\/af-empty>/g)) expect(m[0], f).not.toMatch(/<af-help text/);
      const empties = src.match(/<af-empty[\s\S]*?<\/af-empty>/g) ?? [];
      // the page header's help slot is the page's one help place (af-page-header)
      const outside = src.replace(/<af-empty[\s\S]*?<\/af-empty>/g, "").replace(/<af-page-header[\s\S]*?<\/af-page-header>/g, "");
      // a help template built outside must end inside an af-empty: held in a const that an af-empty interpolates, or
      // handed as an argument to a method that interpolates one of its parameters into an af-empty
      for (const m of outside.matchAll(/slot="help"/g)) {
        const head = outside.slice(0, m.index);
        const opened = head.lastIndexOf("html`");
        const held = /const (\w+) = $/.exec(head.slice(0, opened));
        const call = /this\.(\w+)\([^;]*$/.exec(head.slice(0, opened));
        // the method's own definition (its parameter list is followed by the return type), not a call of it
        const params = call ? ((new RegExp(`\\b${call[1]}\\(([^)]*)\\)\\s*:\\s*\\w`).exec(src)?.[1] ?? "").match(/\w+(?=:)/g) ?? []) : [];
        const names = held ? [held[1]!] : params;
        expect(
          names.some((n) => empties.some((e) => e.includes(`\${${n}}`))),
          `${f}: slot="help" at ${m.index} is neither held for nor handed to an af-empty`,
        ).toBe(true);
      }
    }
  });
});
