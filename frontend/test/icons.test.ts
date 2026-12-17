// @vitest-environment happy-dom
import { ArrowUpRight, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Cast, ExternalLink, House, Moon, Repeat, Save, Send, SquareArrowOutUpRight, ToggleRight, User } from "lucide";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { icon as editorIcon } from "../src/editor/icons";
import { AfIcon, batteryIcon, hasIcon, iconNode } from "../src/components/af-icon";

describe("battery icon", () => {
  it("shows a full battery from 70 %, never the empty outline", () => {
    expect(iconNode(batteryIcon(100))).toBe(BatteryFull);
    expect(iconNode(batteryIcon(70))).toBe(BatteryFull);
    expect(iconNode(batteryIcon(69))).toBe(BatteryMedium);
    expect(iconNode(batteryIcon(30))).toBe(BatteryMedium);
    expect(iconNode(batteryIcon(29))).toBe(BatteryLow);
    expect(iconNode(batteryIcon(15))).toBe(BatteryLow);
    expect(iconNode(batteryIcon(14))).toBe(BatteryWarning);
  });
});

describe("shared icon set", () => {
  it("has every icon the views used to draw themselves", () => {
    for (const name of [
      "lock",
      "info",
      "camera",
      "crop",
      "sliders",
      "back",
      "pencil",
      "eye",
      "alert",
      "bug",
      "folder-plus",
      "plus-small",
      "clock",
      "chevron-up",
      "undo",
      "redo",
      "portrait",
      "landscape",
      "minus",
    ]) {
      expect(hasIcon(name), name).toBe(true);
    }
  });
});

describe("icons of conditions and repeating times", () => {
  it("maps home, person, toggle and repeat to their lucide glyphs and draws each one", async () => {
    const mapping = { home: House, person: User, toggle: ToggleRight, repeat: Repeat };
    for (const [name, glyph] of Object.entries(mapping)) {
      expect(iconNode(name), name).toBe(glyph);
      const el = document.createElement("af-icon") as AfIcon;
      el.name = name;
      document.body.append(el);
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector("svg path, svg circle, svg rect, svg line"), name).not.toBeNull();
      el.remove();
    }
    // a calendar is not part of the set: rules repeat, they are not dates
    expect(hasIcon("calendar")).toBe(false);
  });
});

describe("editor icons in the shared set", () => {
  it("renders a path for every glyph the editor controls need, and the editor markup uses af-icon for them", async () => {
    for (const name of ["eraser", "maximize-2", "mirror-lr", "mirror-tb"]) {
      expect(hasIcon(name), name).toBe(true);
      const el = document.createElement("af-icon") as AfIcon;
      el.name = name;
      document.body.append(el);
      await el.updateComplete;
      expect(el.shadowRoot!.querySelector("svg path, svg line"), name).not.toBeNull();
      el.remove();
      expect(editorIcon(name)).toContain(`<af-icon class="i " name="${name}"`);
    }
    expect(editorIcon("aperture")).toContain("<svg");
  });
});

describe("one glyph, one meaning", () => {
  it("draws links that leave the panel with their own glyph, never the send glyph", () => {
    expect(hasIcon("external")).toBe(true);
    expect(iconNode("external")).not.toBe(iconNode("send"));
  });
});

describe("send glyph", () => {
  it("is a picture going onto a screen, never an arrow or the paper plane that read as leaving the app", () => {
    expect(iconNode("send")).toBe(Cast);
    for (const external of [SquareArrowOutUpRight, ExternalLink, ArrowUpRight, Send]) expect(iconNode("send")).not.toBe(external);
  });

  it("is never used for a link that opens outside the panel", () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));
    for (const file of files(join(__dirname, "../src"))) {
      const text = readFileSync(file, "utf8");
      // a docs or help link opens a new tab: it takes the external glyph
      for (const m of text.matchAll(/icon="send"[^\n]*openDocs/g)) expect.fail(`${file}: ${m[0]}`);
    }
  });
});

describe("save and moon", () => {
  it("map to Lucide save (the quiet save button) and moon (the one glyph for asleep)", () => {
    expect(iconNode("save")).toBe(Save);
    expect(iconNode("moon")).toBe(Moon);
  });
});

describe("filled grammar", () => {
  afterEach(() => document.body.replaceChildren());
  const NAMES = [
    "wall",
    "frames",
    "library",
    "schedules",
    "activity",
    "help",
    "strength",
    "exposure",
    "contrast",
    "highlights",
    "shadows",
    "saturation",
    "warmth",
    "sharpness",
    "formats",
    "star",
    "folder",
    "trash",
  ];

  async function draw(name: string, filled: boolean): Promise<AfIcon> {
    const el = document.createElement("af-icon") as AfIcon;
    el.name = name;
    el.filled = filled;
    document.body.append(el);
    await el.updateComplete;
    return el;
  }

  it.each(NAMES)("draws %s from our own body and detail paths in both forms", async (name) => {
    expect(hasIcon(name)).toBe(true);
    for (const filled of [false, true]) {
      const el = await draw(name, filled);
      const svg = el.shadowRoot!.querySelector("svg")!;
      expect(svg.children.length, name).toBeGreaterThan(0);
      // every shape carries one grammar class: .b body, .d detail, .r line, .h always filled, .cut the cut out of a half
      for (const child of svg.children) expect(child.getAttribute("class"), name).toMatch(/^(b|d|r|h|cut)$/);
      expect(el.hasAttribute("filled")).toBe(filled);
    }
  });

  it("fills the body with the ink and cuts the details out in the host's surface only when filled", () => {
    const css = ([AfIcon.styles] as unknown[])
      .flat(Infinity)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
    expect(css).toMatch(/:host\(\[filled\]\) \.b \{ fill: currentColor; \}/);
    expect(css).toMatch(/:host\(\[filled\]\) \.d \{ stroke: var\(--af-icon-cut\); \}/);
    expect(css).toMatch(/\.h \{ fill: currentColor; stroke: none; \}/);
    expect(css).toMatch(/\.cut \{ display: none; \}/);
  });

  it("leaves every other icon alone when filled", async () => {
    const el = await draw("check", true);
    expect(el.shadowRoot!.querySelectorAll("svg [class]")).toHaveLength(0);
    expect(el.shadowRoot!.querySelectorAll("svg path")).toHaveLength(iconNode("check")!.length);
  });
});

describe("editor 22 px icons", () => {
  afterEach(() => document.body.replaceChildren());
  it("give the 22 px glyphs their own 1.5 stroke, the others follow the --af-icon-stroke token", async () => {
    document.body.innerHTML = editorIcon("crop", "s22") + editorIcon("crop");
    const [fine, normal] = [...document.querySelectorAll<AfIcon>("af-icon")] as [AfIcon, AfIcon];
    await fine.updateComplete;
    await normal.updateComplete;
    expect(fine.style.getPropertyValue("--af-icon-stroke-own")).toBe("1.5");
    expect(normal.style.getPropertyValue("--af-icon-stroke-own")).toBe("");
    expect(normal.shadowRoot!.querySelector("svg")!.hasAttribute("stroke-width")).toBe(false);
  });
});

describe("icon stroke token", () => {
  it("af-icon draws its stroke from --af-icon-stroke, 1.75 and 1.5 at the 22 px phone size", () => {
    const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8");
    expect(tokens).toMatch(/--af-icon-size: 20px;\s*--af-icon-stroke: 1\.75;/);
    const narrow = tokens.slice(tokens.indexOf(':host([size="narrow"])'));
    expect(narrow).toMatch(/--af-icon-size: 22px;\s*--af-icon-stroke: 1\.5;/);
    const css = (AfIcon.styles as unknown as { cssText: string }[]).map((s) => s.cssText).join("\n");
    expect(css).toMatch(/stroke-width: var\(--af-icon-stroke-own, var\(--af-icon-stroke, 1\.75\)\)/);
  });
});
