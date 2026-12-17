// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import gate, { collect, failures, inPage } from "../lab/gates/rhythm.mjs";

type Found = { headings: string[]; gaps: string[]; runs: string[]; measured: Record<string, number> };

/** happy-dom has no layout: every element states its box as data-box="x y w h"; the gate only reads boxes and styles. */
const box = (el: Element | null): DOMRect => {
  const [x = 0, y = 0, w = 0, h = 0] = (el?.getAttribute("data-box") ?? "").split(" ").map(Number);
  return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y, toJSON: () => ({}) } as DOMRect;
};
let restore: () => void = () => {};
beforeEach(() => {
  const el = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    return box(this);
  };
  restore = () => (Element.prototype.getBoundingClientRect = el);
});
afterEach(() => {
  restore();
  document.body.innerHTML = "";
});

/**
 * The info column of the frame detail in the fixed form: a 1 px divider, 24 px to the section heading (20 px, 600),
 * 12 px to the content, 16 px between blocks, a sub-heading in 15 px 600, 24 px from the last content to the next divider.
 */
const fixed = { subSize: 15, secondTop: 279, voidAt: 0 };
function render(o: typeof fixed): void {
  const sec = "border-top-width: 1px; border-top-style: solid; border-top-color: rgb(0, 0, 0); --af-info-gap: 24px";
  const h2 = "font-size: 20px; font-weight: 600";
  const t2 = o.secondTop;
  document.body.innerHTML = `
    <div class="side" data-box="0 0 400 600">
      <section class="sec" style="${sec}" data-box="0 100 400 156">
        <div class="sec-head" data-box="0 125 400 28"><h2 class="section-heading" style="${h2}" data-box="0 125 120 28">Akku</h2></div>
        <p data-box="0 165 300 22">Noch kein Akkuwert.</p>
        <div class="sub-group" data-box="0 203 400 52">
          <span class="sub-heading" style="font-size: ${o.subSize}px; font-weight: 600" data-box="0 203 80 22">Größe</span>
          <span data-box="0 ${o.voidAt || 233} 200 22">13,3 Zoll</span>
        </div>
      </section>
      <section class="sec" style="${sec}" data-box="0 ${t2} 400 88">
        <div class="sec-head" data-box="0 ${t2 + 25} 400 28"><h2 class="section-heading" style="${h2}" data-box="0 ${t2 + 25} 140 28">Als Nächstes</h2></div>
        <p data-box="0 ${t2 + 65} 300 22">Keine Diashow wechselt diesen Rahmen.</p>
      </section>
      <section class="sec" style="${sec}" data-box="0 ${t2 + 111} 400 88">
        <div class="sec-head" data-box="0 ${t2 + 136} 400 28"><h2 class="section-heading" style="${h2}" data-box="0 ${t2 + 136} 100 28">Verlauf</h2></div>
        <p data-box="0 ${t2 + 176} 300 22">Noch kein Bild gesendet.</p>
      </section>
      <section class="sec" style="${sec}" data-box="0 ${t2 + 222} 400 88">
        <div class="sec-head" data-box="0 ${t2 + 247} 400 28"><h2 class="section-heading" style="${h2}" data-box="0 ${t2 + 247} 160 28">Ausrichtung</h2></div>
        <p data-box="0 ${t2 + 287} 300 22">So hängt der Rahmen an der Wand.</p>
      </section>
    </div>`;
}

describe("rhythm gate", () => {
  it("passes the fixed info column and measured every kind", () => {
    render(fixed);
    const found = collect(document) as Found;
    expect(failures(found)).toEqual([]);
    expect(found.measured).toEqual({ sections: 4, subs: 1, pairs: 3 });
  });

  it("fails a sub-heading set like its section heading", () => {
    render({ ...fixed, subSize: 20 });
    expect((collect(document) as Found).headings).toEqual(['section "Akku": the heading and the sub-heading "Größe" are both 20 px 600']);
  });

  it("fails a section that stands further from the one before than the others", () => {
    render({ ...fixed, secondTop: 295 });
    const found = collect(document) as Found;
    expect(found.gaps).toEqual(['div.side: last content to divider is 24 px, but "Akku" to the divider of "Als Nächstes" 40 px']);
    expect(found.runs).toEqual([]);
  });

  it("fails an empty run inside a section longer than the section gap", () => {
    // the value of the sub-group 40 px under its sub-heading: an empty placeholder between them
    render({ ...fixed, voidAt: 265 });
    expect((collect(document) as Found).runs).toEqual(['section "Akku": 40 px empty between y 225 and 265, more than the section gap 24 px']);
  });

  it("measures a help mark by its glyph, not by the hit box of its link hanging below the line", () => {
    const sec = "border-top-width: 1px; border-top-style: solid; border-top-color: rgb(0, 0, 0); --af-info-gap: 24px";
    const h2 = "font-size: 20px; font-weight: 600";
    const section = (top: number, name: string, tail = ""): string => `
      <section class="sec" style="${sec}" data-box="0 ${top} 400 100">
        <div class="sec-head" data-box="0 ${top + 25} 400 28"><h2 class="section-heading" style="${h2}" data-box="0 ${top + 25} 100 28">${name}</h2></div>
        <p data-box="0 ${top + 65} 300 22">Ein Satz.</p>${tail}
      </section>`;
    // the line ends at top + 87; its help mark draws 16 px inside it, the link around it is 28 px and ends 3 px lower
    document.body.innerHTML = `<div class="side" data-box="0 0 400 600">${section(100, "Eins", `<af-help data-box="0 ${100 + 71} 16 16"></af-help>`)}${section(225, "Zwei")}${section(350, "Drei")}</div>`;
    const host = document.querySelector("af-help")!;
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<a class="icon" href="#h" data-box="0 ${100 + 65} 28 28"><af-icon data-box="0 ${100 + 71} 16 16"></af-icon></a>`;
    expect(failures(collect(document) as Found)).toEqual([]);
    // the same box on a link of the page is content, the gap to the next divider is short
    root.innerHTML = "";
    host.insertAdjacentHTML("afterend", `<a href="#x" data-box="0 ${100 + 65} 28 28">Mehr</a>`);
    expect((collect(document) as Found).gaps).toHaveLength(1);
  });

  it("runs from the source the lab passes to the browser", async () => {
    render({ ...fixed, subSize: 20 });
    const run = new Function(`return ${inPage}`)() as () => Found;
    expect(failures(run())).toHaveLength(1);
    expect(await gate.run({ evaluate: async (src: string) => new Function(`return ${src}`)() })).toHaveLength(1);
    expect(await gate.run(null)).toEqual([]);
  });
});

describe("type hierarchy tokens", () => {
  const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8");
  /** The font shorthand of a token in a block of tokens.css, following one var() step. */
  const font = (block: string, name: string): string => {
    const value = new RegExp(`${name}: ([^;]+);`).exec(block)?.[1] ?? "";
    const ref = /^var\((--af-type-[a-z-]+)\)$/.exec(value)?.[1];
    return ref ? font(block, ref) : value;
  };
  const narrow = tokens.slice(tokens.indexOf(':host([size="narrow"])'));
  const sizeOf = (f: string): string => /\S+\/\S+/.exec(f)?.[0].split("/")[0] ?? "";

  it("a section heading and a sub-heading differ in size on every width", () => {
    const section = font(tokens, "--af-type-section");
    const sub = font(tokens, "--af-type-sub");
    expect(section).toMatch(/^600 1\.25rem\//);
    expect(sizeOf(section)).not.toBe(sizeOf(sub));
    // narrow overrides the ui type the sub-heading follows; the section heading keeps its size
    const subNarrow = font(narrow, "--af-type-ui-strong");
    expect(sizeOf(subNarrow)).not.toBe(sizeOf(section));
  });
});
