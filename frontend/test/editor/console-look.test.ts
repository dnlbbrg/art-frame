// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { dictionaries, setLanguage } from "../../src/i18n";
import "../../src/editor/strings";
import { hintPhrases, KEY_GROUPS, MAT_FADE, matGridHtml, matLineAlpha, rulerHtml, stageGround, tileWidths, tipWithKey } from "../../src/editor/engine";
import { menuRowHtml, Popups, type Env } from "../../src/editor/controls";
import { AfToolItem } from "../../src/components/af-tool-item";
import { studioTargets } from "../../src/editor/targets";
// @ts-expect-error plain ESM script without types
import { scanFile } from "../../scripts/check-tokens.mjs";

const css = ["studio.css", "studio-shortcuts.css"].map((f) => readFileSync(join(__dirname, "../../src/editor", f), "utf8")).join("\n");
/** The declarations of the first rule whose selector line is exactly `sel`. */
const rule = (sel: string): string => css.match(new RegExp(`^${sel.replace(/[.[\]"=()*>:+-]/g, "\\$&")} \\{([^}]*)\\}`, "m"))?.[1] ?? "";

afterEach(() => setLanguage("de"));

async function mountTile(props: Partial<AfToolItem>): Promise<AfToolItem> {
  const el = document.createElement("af-tool-item") as AfToolItem;
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

describe("stage ground", () => {
  it("keeps one judging grey in every mode and only darkens for the views Rahmen and Geteilt", () => {
    expect(stageGround("photo")).toBe("cut");
    expect(stageGround("proof")).toBe("present");
    expect(stageGround("split")).toBe("present");
  });

  it("cross-fades the ground slowly and runs it under the view plate's row", () => {
    expect(rule(".ground")).toMatch(/grid-row: 2 \/ -1/);
    expect(rule(".ground")).toMatch(/transition: opacity var\(--af-dur-slow\)/);
  });
});

describe("rulers", () => {
  const scr = { x: 100, y: 80, w: 203, h: 270 };
  const html = rulerHtml(scr, { x: 16, y: 16 }, 10, 20.3, 27);
  const pos = (cls: string): { left: number; top: number; text: string }[] =>
    [...html.matchAll(new RegExp(`<span class="${cls}" style="left:([\\d.]+)px;top:([\\d.]+)px">([^<]*)</span>`, "g"))].map((m) => ({ left: +m[1]!, top: +m[2]!, text: m[3]! }));

  it("sets the top figures on the frame's top edge, one every 5 cm from the screen's left edge", () => {
    const rx = pos("rx");
    expect(rx.map((r) => r.text)).toEqual(["0", "5", "10", "15", "20"]);
    expect(rx.map((r) => r.left)).toEqual([100, 150, 200, 250, 300]);
    expect(new Set(rx.map((r) => r.top))).toEqual(new Set([64]));
  });

  it("sets the left figures beside the frame's left edge, sharing the origin", () => {
    const ry = pos("ry");
    expect(ry.map((r) => r.text)).toEqual(["5", "10", "15", "20", "25"]);
    expect(ry.map((r) => r.top)).toEqual([130, 180, 230, 280, 330]);
    expect(new Set(ry.map((r) => r.left))).toEqual(new Set([84]));
  });

  it("takes the rim of each axis, because a true frame is thicker on one axis than on the other", () => {
    const uneven = rulerHtml(scr, { x: 16, y: 30 }, 10, 20.3, 27);
    expect(uneven).toContain('class="rx" style="left:100px;top:50px"');
    expect(uneven).toContain('class="ry" style="left:84px;top:130px"');
    expect(uneven).toContain('class="ru" style="left:84px;top:50px"');
  });

  it("names the unit once, in the corner where both rulers meet", () => {
    expect(pos("ru")).toEqual([{ left: 84, top: 64, text: "cm" }]);
  });

  it("draws a hairline tick per figure and hides the rulers in Licht und Farbe and the dark views", () => {
    expect(rule(".rulers span::after")).toMatch(/content: ""/);
    expect(rule(".rulers .rx::after")).toMatch(/width: var\(--af-line-w\); height: var\(--af-space-1\)/);
    expect(rule(".rulers .ry::after")).toMatch(/width: var\(--af-space-1\); height: var\(--af-line-w\)/);
    expect(css).toMatch(/\.stage\[data-ground="present"\] \.rulers, \.stage\[data-tool="light"\] \.rulers \{ opacity: 0; \}/);
  });
});

describe("cutting mat", () => {
  /* the same screen and scale as the rulers above: origin (100, 80), 1 cm = 10 px */
  const scr = { x: 100, y: 80 };
  const lines = (html: string, set: "cm" | "cm5", cls: "v" | "h"): number[] => {
    const part = html.match(new RegExp(`<div class="${set}"[^>]*>(.*?)</div>`))?.[1] ?? "";
    return [...part.matchAll(new RegExp(`<i class="${cls}" style="(?:left|top):([\\d.-]+)px">`, "g"))].map((m) => +m[1]!);
  };

  it("lands every 5 cm line on a ruler figure and every cm line between them, from the rulers' origin", () => {
    const html = matGridHtml(scr, 10, 400, 300);
    const ticks = [...rulerHtml({ ...scr, w: 203, h: 270 }, { x: 16, y: 16 }, 10, 20.3, 27).matchAll(/class="rx" style="left:([\d.]+)px/g)].map((m) => +m[1]!);
    expect(lines(html, "cm5", "v").filter((x) => x >= 100 && x <= 300)).toEqual(ticks);
    expect(lines(html, "cm5", "v")).toEqual([0, 50, 100, 150, 200, 250, 300, 350, 400]);
    expect(lines(html, "cm", "v").slice(0, 5)).toEqual([10, 20, 30, 40, 60]);
    expect(lines(html, "cm5", "h")).toEqual([30, 80, 130, 180, 230, 280]);
    expect(lines(html, "cm", "h").slice(0, 4)).toEqual([0, 10, 20, 40]);
  });

  it("converts cm to px at the frame's scale, so the grid follows the zoom", () => {
    expect(lines(matGridHtml(scr, 24.5, 400, 300), "cm5", "v")).toEqual([100, 222.5, 345]);
    expect(lines(matGridHtml({ x: 33.3, y: 0 }, 13.37, 200, 10), "cm", "v")[0]).toBeCloseTo(33.3 - 2 * 13.37, 2);
  });

  it("fades the cm lines out as they close up and keeps the 5 cm lines, so zooming out shows no moiré", () => {
    expect(matLineAlpha(MAT_FADE.full)).toBe(1);
    expect(matLineAlpha(30)).toBe(1);
    expect(matLineAlpha(MAT_FADE.gone)).toBe(0);
    expect(matLineAlpha(2)).toBe(0);
    expect(matLineAlpha((MAT_FADE.gone + MAT_FADE.full) / 2)).toBeCloseTo(0.5, 5);
    const far = matGridHtml(scr, 4, 400, 300);
    expect(lines(far, "cm", "v")).toEqual([]);
    expect(far).toContain('<div class="cm" style="--_a:0.00">');
    expect(far).toContain('<div class="cm5" style="--_a:1.00">');
    expect(lines(far, "cm5", "v")).toEqual([0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340, 360, 380, 400]);
    expect(matGridHtml(scr, 0.5, 400, 300)).toBe("");
  });

  it("draws the mat in the neutral stage grey with grid tokens and a fixed spacing until the scale is known", () => {
    expect(rule(".ground.cut")).toMatch(/background-color: var\(--af-surface-stage\)/);
    expect(rule(".ground.cut .cm")).toMatch(/var\(--af-stage-grid\)/);
    expect(rule(".ground.cut .cm5")).toMatch(/var\(--af-stage-grid-major\)/);
    expect(rule(".ground.cut > div")).toMatch(/opacity: var\(--_a\)/);
    expect(css).toMatch(/\.ground\.cut:not\(\[data-scale\]\) \{[^}]*background-size: var\(--af-stage-grid-fallback\)/);
  });
});

describe("crop handles and the view plate", () => {
  it("shows and arms the crop handles only in Zuschnitt", () => {
    expect(rule('.stage:not([data-tool="crop"]) .handles')).toMatch(/opacity: 0/);
    expect(rule('.stage:not([data-tool="crop"]) .handles .h')).toMatch(/pointer-events: none/);
  });

  it("gives the view plate its own row under the picture instead of floating over the canvas", () => {
    expect(rule(".stage")).toMatch(/grid-template-rows: auto minmax\(0, 1fr\) auto/);
    const plate = rule(".view-corner");
    expect(plate).toMatch(/grid-row: 3/);
    expect(plate).not.toMatch(/position: absolute/);
  });

  it("keeps the view names on a phone", () => {
    expect(css).not.toMatch(/#app\[data-size="narrow"\] \.vbtn \.lbl/);
    expect(css).not.toMatch(/#app\[data-size="narrow"\] \.vseg button \{ width: var\(--c-h\)/);
  });
});

describe("edited mark", () => {
  it("is a small absolute dot on a tool that never takes label width", async () => {
    const tile = await mountTile({ label: "Drehen", changed: true });
    const dot = tile.shadowRoot!.querySelector(".dot")!;
    expect(dot).not.toBeNull();
    expect(dot.getAttribute("aria-hidden")).toBe("true");
    const styles = (AfToolItem.styles as unknown[]).flat(Infinity).map((x) => (x as { cssText?: string }).cssText ?? "").join(" ");
    expect(styles).toMatch(/\.dot \{[^}]*position: absolute/);
    expect((await mountTile({ label: "Drehen" })).shadowRoot!.querySelector(".dot")).toBeNull();
  });

  it("shows on a mode only while that mode is not open (the shared tabs draw the dot)", async () => {
    await import("../../src/components/af-segmented-nav");
    const nav = document.createElement("af-segmented-nav") as HTMLElement & { items: unknown[]; value: string; mode: string; updateComplete: Promise<unknown> };
    nav.mode = "tabs";
    nav.items = [
      { id: "crop", label: "Zuschnitt", href: "", changed: true, tip: "Zuschnitt (C)" },
      { id: "light", label: "Licht", href: "", changed: true },
    ];
    nav.value = "crop";
    document.body.append(nav);
    await nav.updateComplete;
    const tabs = [...nav.shadowRoot!.querySelectorAll<HTMLElement>('[role="tab"]')];
    expect(tabs.map((b) => !!b.querySelector(".dot"))).toEqual([false, true]);
    expect(tabs[0]!.dataset.tip).toBe("Zuschnitt (C)");
    nav.remove();
  });
});

describe("tool row on a phone", () => {
  it("leaves the tiles alone when the row fits", () => {
    expect(tileWidths(400, [80, 80, 80], 4)).toBeNull();
  });

  it("widens every tile evenly so whole tiles plus half of the next fill the row", () => {
    const ws = tileWidths(382, [84, 72, 72, 90, 72, 72, 76, 72, 80], 0)!;
    const grow = ws[0]! - 84;
    expect(grow).toBeGreaterThanOrEqual(0);
    for (const [i, w] of [84, 72, 72, 90, 72, 72, 76, 72, 80].entries()) expect(ws[i]).toBeCloseTo(w + grow, 6);
    let x = 0;
    let i = 0;
    while (x + ws[i]! <= 382 + 1e-6) x += ws[i++]!;
    expect(382 - x).toBeCloseTo(ws[i]! / 2, 6);
  });

  it("counts the gap between tiles", () => {
    const ws = tileWidths(300, [80, 80, 80, 80, 80], 4)!;
    const w = ws[0]!;
    // three whole tiles with their gaps, then half of the fourth
    expect(3 * (w + 4) + w / 2).toBeCloseTo(300, 6);
    expect(w).toBeGreaterThan(80);
  });

  it("fades the row where more tools wait", () => {
    expect(rule(".c-items.more-r")).toMatch(/mask-image/);
  });
});

describe("panel head grammar", () => {
  it("gives Frei's two pixel fields the whole head line on a phone, as width × height", () => {
    /* beside the name the second field ran off the edge at 390 px; the open tool above names them */
    expect(css).toMatch(/#app\[data-size="narrow"\] \.lv3\.frei > \.c-vl, #app\[data-size="narrow"\] \.lv3\.frei > \.c-hl \{ display: none; \}/);
    expect(rule('#app[data-size="narrow"] .lv3.frei > .c-act')).toMatch(/grid-column: 1 \/ -1/);
    expect(rule('#app[data-size="narrow"] .c-act .opts.fields.px .fx')).toMatch(/display: inline/);
  });
});

describe("phone top bar", () => {
  it("gives the generic targets a short name in both languages", () => {
    setLanguage("de");
    expect(studioTargets([], []).targets.map((x) => x.short)).toEqual(["Hochformat", "Querformat"]);
    setLanguage("en");
    expect(studioTargets([], []).targets.map((x) => x.short)).toEqual(["Portrait", "Landscape"]);
  });

  it("keeps the x at the left and puts the format under the title; the action group moves to the foot", () => {
    expect(rule('#app[data-size="narrow"] .topbar')).toMatch(/grid-template-columns: auto minmax\(0, 1fr\) auto/);
    expect(rule('#app[data-size="narrow"] .c-title')).toMatch(/display: grid/);
    expect(rule('#app[data-size="narrow"] .foot .c-actions')).toMatch(/flex: 1/);
    expect(css).not.toMatch(/\.tbtn|c-target|\.c-done/);
  });
});

describe("shortcut hints in menus and tooltips", () => {
  it("draws a menu row's shortcut as caps, like the overview", () => {
    const html = menuRowHtml({ label: "Werkzeuge ausblenden", kbd: ["H"] }, "pc");
    expect(html).toMatch(/<span class="kbd" slot="trailing"><span class="kc-combo"><kbd class="kc">H<\/kbd><\/span><\/span>/);
    expect(menuRowHtml({ label: "Gesamtes Foto", kbd: ["shift", "1"] }, "mac").match(/<kbd/g)).toHaveLength(2);
    expect(menuRowHtml({ label: "Alles zurücksetzen" }, "mac")).not.toContain("kbd");
  });

  it("names a key in a tooltip in parentheses, never after a middle dot", () => {
    expect(tipWithKey("Zuschnitt", "c")).toBe("Zuschnitt (C)");
    expect(tipWithKey("Original", "\\")).toBe("Original (\\)");
    for (const lang of ["de", "en"] as const) {
      const studio = Object.entries(dictionaries[lang]).filter(([k]) => k.startsWith("studio."));
      expect(studio.filter(([, v]) => v.includes("·"))).toEqual([]);
    }
  });

  it("drops the prose key line under the menu", () => {
    expect(dictionaries.de["studio.moreHead"]).toBeUndefined();
    expect(css).not.toMatch(/\.mhead/);
  });
});

describe("shortcut overview", () => {
  it("lets a hint wrap only after a comma, never inside a phrase", () => {
    setLanguage("de");
    const move = KEY_GROUPS.flatMap((g) => g.rows).find((r) => r.l === "k.move")!;
    expect(hintPhrases(move.hint!)).toEqual([
      ["k.with", ["shift"], "k.moveFine"],
      ["k.with", ["alt"], "k.moveFiner"],
    ]);
    const straighten = KEY_GROUPS.flatMap((g) => g.rows).find((r) => r.l === "k.straighten")!;
    expect(hintPhrases(straighten.hint!)).toEqual([["k.straightenStep"], ["k.with", ["shift"], "k.straightenBig"]]);
    setLanguage("en");
    expect(hintPhrases(move.hint!)).toHaveLength(2);
    expect(rule(".ks-ph")).toMatch(/white-space: nowrap/);
  });

  it("gives a question's sentence the body type and the dialog's indent, wide enough for three actions", () => {
    expect(css).toMatch(/^af-dialog > p \{ margin: 0; padding: 0 var\(--af-space-6\) var\(--af-space-2\); font: var\(--af-type-body\); color: var\(--af-text-2\)/m);
    expect(readFileSync(join(__dirname, "../../src/editor/controls.ts"), "utf8")).toMatch(/dlg\.dialogSize = size \?\? "md"/);
  });

  it("hides the close line of the overview on a phone", () => {
    expect(css).toMatch(/^#app\[data-size="narrow"\] \.ks-closehint \{\s*display: none;\s*\}/m);
  });

  it("leaves the dialog frame, scrim, close button and fades to af-dialog", () => {
    expect(css).not.toMatch(/^\.(dialog|scrim)\b|\.ks-body\.more-b|dlgin/m);
  });

  it("starts focus on the title without a ring", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    const app = document.createElement("main");
    root.append(app);
    const env = { app, root, reduced: () => true, tween: () => ({}), tick: () => {}, box: () => app.getBoundingClientRect() } as unknown as Env;
    const ui = new Popups(env);
    const dlg = ui.dialog({ title: "Tastenkürzel", focusTitle: true, actions: [] });
    await dlg.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    const h2 = dlg.shadowRoot!.querySelector<HTMLElement>("h2")!;
    expect(dlg.localName).toBe("af-dialog");
    expect(h2.getAttribute("tabindex")).toBe("-1");
    expect(dlg.shadowRoot!.activeElement).toBe(h2);
    ui.closeDialog();
    ui.dialog({ title: "Frage", actions: [{ label: "Ja", kind: "primary", focus: true }] });
    // the af-button renders after the dialog opened; the focus follows its first render
    await new Promise((r) => setTimeout(r, 0));
    expect(root.activeElement?.textContent).toBe("Ja");
    ui.closeDialog();
    host.remove();
  });
});

describe("studio.css on the shared scales", () => {
  it("has no length, font, radius, z, easing, opacity, transform or mix literal left", () => {
    expect(scanFile("src/editor/studio.css", css, { constants: new Set() }).map((h: { line: number; rule: string; value: string }) => `${h.line} ${h.rule} ${h.value}`)).toEqual([]);
  });

  it("switches the console layout at the 1200 breakpoint in range syntax", () => {
    expect(css).toMatch(/@media \(width < 1200px\)/);
    expect(css).not.toMatch(/max-width: 1279px/);
  });

  it("layers by name, the floating layers on the shared scale", () => {
    expect(rule(".menu")).toMatch(/z-index: var\(--af-z-popover\)/);
    expect(rule(".tooltip")).toMatch(/z-index: var\(--af-z-tooltip\)/);
    expect(rule(".toasts")).toMatch(/z-index: var\(--af-z-toast\)/);
  });

  it("puts no wash behind the open tool or the checked target and no line under the open tool", () => {
    expect(css).not.toMatch(/\.citem\[aria-selected="true"\] \{[^}]*background/);
    expect(css).not.toMatch(/\.tp-row\[selected\] \{[^}]*background/);
    expect(css).not.toMatch(/--af-warning-wash|--af-danger-wash/);
    // the open tool is ink and bold, its icon filled: no underline, no rule, no text decoration (owner 2026-12-14)
    const tool = (AfToolItem.styles as unknown[]).flat(Infinity).map((x) => (x as { cssText?: string }).cssText ?? "").join(" ");
    const own = ((AfToolItem.styles as unknown[]).at(-1) as { cssText: string }).cssText;
    expect(own).not.toMatch(/::after|::before|text-decoration|border-bottom|--af-selected-rule|--af-tool-mark-scale/);
    expect(tool).toMatch(/:host\(\[selected\]\) \{[^}]*color: var\(--af-text\)/);
    expect(tool).toMatch(/:host\(\[selected\]\) \.lbl \{[^}]*font-weight: var\(--af-weight-strong\)/);
    expect(css).not.toMatch(/--af-tool-mark-scale/);
    expect(tool).not.toMatch(/background(-color)?: var\(--af-(hover|pressed|selected-wash)/);
    expect(css).not.toMatch(/\.citem/);
  });

  it("keeps the console header in line with the fill-less view plate", () => {
    expect(css).not.toMatch(/keeps\s+the strong neutral fill/);
  });
});
