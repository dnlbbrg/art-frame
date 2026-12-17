import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { checkPictureRings, checkShot, checkShots, checkTextures, checkTokens, pictureParents, runGates, sourceFiles, STRIPES_PENDING } from "../lab/look-gate.mjs";
// @ts-expect-error plain ESM script without types
import { stateFileEntries, uncover } from "../lab/lab-common.mjs";

const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8") + readFileSync(join(__dirname, "../src/styles/tokens-features.css"), "utf8");
/** The committed tokens with one light declaration replaced. */
const withLight = (name: string, value: string): string => tokens.replace(new RegExp(`(:host \\{[\\s\\S]*?${name}:)[^;]+;`), `$1 ${value};`);
const fails = (css: string): string[] => (checkTokens(css) as { fails: string[] }).fails;

describe("look gate", () => {
  it("passes the committed tokens", () => {
    expect(fails(tokens)).toEqual([]);
  });

  it("fails on a cream ground, an ivory card and a peach wash", () => {
    expect(fails(withLight("--af-surface-ground", "#f1eadf")).join("\n")).toMatch(/--af-surface-ground: .* is cream/);
    expect(fails(withLight("--af-surface-raised", "#faf6ef")).join("\n")).toMatch(/--af-surface-raised: .* is cream/);
    expect(fails(withLight("--af-danger-wash", "color-mix(in srgb, #b33c00 7%, #ffffff)")).join("\n")).toMatch(/--af-danger-wash: .* is cream/);
  });

  it("fails on blue anywhere in the interface", () => {
    expect(fails(withLight("--af-accent", "#03a9f4")).join("\n")).toMatch(/--af-accent: .* is blue/);
  });

  it("fails on a pink selection wash and a brown near-black", () => {
    expect(fails(withLight("--af-selected-wash", "color-mix(in srgb, #b21318 8%, #ffffff)")).join("\n")).toMatch(/--af-selected-wash: .* is tinted/);
    expect(fails(withLight("--af-surface-sunken", "#2b2520")).join("\n")).toMatch(/--af-surface-sunken: .* is tinted near-black/);
    // the walnut of the Gen 2 frame is a drawn material, its dark browns are wood
    expect(fails(withLight("--af-frame-walnut-groove", "#2b2520")).join("\n")).not.toMatch(/--af-frame-walnut-groove/);
  });
});

type Src = { path: string; source: string };
const rings = (files: Src[]): string[] => checkPictureRings(files) as string[];
/** A Lit module with one template and one stylesheet. */
const mod = (template: string, styles: string, path = "src/views/x/tile.ts"): Src => ({
  path,
  source: `import { css, html } from "lit";\nclass X {\n  static styles = css\`${styles}\`;\n  render() {\n    return html\`${template}\`;\n  }\n}\n`,
});

describe("look gate: picture tokens", () => {
  it("keeps the picture selection and focus tokens neutral in light and dark", () => {
    expect(fails(tokens).filter((f) => f.includes("picture"))).toEqual([]);
    expect(fails(withLight("--af-picture-select", "var(--af-accent)")).join("\n")).toMatch(/light --af-picture-select: .* is tinted/);
    expect(fails(withLight("--af-picture-focus", "var(--af-accent)")).join("\n")).toMatch(/--af-picture-focus-ring: var\(--af-picture-focus\) .* is tinted/);
  });
});

describe("look gate: rings next to pictures", () => {
  it("finds a picture's own classes, its two nearest ancestors and its depth, across nested templates", () => {
    const src = 'html`<ul class="grid"><li class="cell"><button class="tile" @click=${() => (a > b ? 1 : 2)}>${ok ? html`<af-image class="pic" src=${u}></af-image>` : nothing}</button></li></ul>`';
    const [p] = pictureParents(src) as { picture: string; classes: string[]; parents: { tag: string; classes: string[] }[]; depth: number }[];
    expect(p!.picture).toBe("af-image");
    expect(p!.classes).toEqual(["pic"]);
    expect(p!.parents).toEqual([
      { tag: "button", classes: ["tile"] },
      { tag: "li", classes: ["cell"] },
    ]);
    expect(p!.depth).toBe(3);
  });

  it.each([
    ["outline", ".tile:focus-visible { outline: 2px solid var(--af-focus); }"],
    ["border", ".tile::after { border: 2px solid var(--af-accent); }"],
    ["box-shadow", '.tile[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--af-accent); }'],
    ["chrome ring", ".tile:focus-visible { box-shadow: var(--af-focus-ring); }"],
    ["selection rule", ".cell.selected .tile { border-color: var(--af-selected-rule, black); }"],
    ["picture itself", "af-image { outline: 2px solid var(--af-accent-text); }"],
  ])("fails on an accent %s on a picture tile", (_name, rule) => {
    const out = rings([mod('<div class="cell"><button class="tile"><af-image></af-image></button></div>', rule)]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/puts the accent next to a picture/);
  });

  it.each([
    ["background", ":host([selected]) .check { background: var(--af-accent); }"],
    ["border colour", ".cell.selected .check { border-color: var(--af-accent); }"],
  ])("fails on a check on a picture filled with the accent %s", (_name, rule) => {
    const out = rings([mod('<div class="pic"><af-image></af-image></div><span class="check"></span>', rule)]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/fills a check on a picture with the accent/);
  });

  it("passes a neutral check on a picture and an accent checkbox in a list row (a class other than .check)", () => {
    const neutral = ":host([selected]) .check { background: var(--af-picture-select); border-color: var(--af-on-image); }";
    expect(rings([mod('<div class="pic"><af-image></af-image></div><span class="check"></span>', neutral)])).toEqual([]);
    const row = '[aria-checked="true"] .box { background: var(--af-accent); border-color: var(--af-accent); }';
    expect(rings([mod('<button class="row"><span class="crop"><af-frame></af-frame></span><span class="box"></span></button>', row)])).toEqual([]);
  });

  it("fails on an accent ring on a host that is the tile, and on the frame around a picture", () => {
    expect(rings([mod('<div class="pic"><af-image></af-image></div>', ":host(:focus-visible) { outline: 2px solid var(--af-focus); }")])).toHaveLength(1);
    expect(rings([mod('<a class="hang"><af-frame></af-frame></a>', ".hang:focus-visible af-frame { outline: 2px solid var(--af-focus); }")])).toHaveLength(1);
  });

  it("passes the picture tokens, accent rings away from pictures and the chrome focus offset", () => {
    const tile = '<div class="cell"><button class="tile"><af-image></af-image></button></div><nav class="tabs"><a class="tab"></a></nav>';
    const styles = [
      ".tile:focus-visible { outline: 2px solid transparent; box-shadow: var(--af-picture-focus-ring); }",
      ".cell.selected .tile { border: 2px solid var(--af-picture-select); }",
      ".tab:focus-visible { outline: 2px solid var(--af-focus); --af-focus-offset: -2px; }",
      ".tab[aria-current] { box-shadow: inset 0 -2px 0 var(--af-selected-rule); }",
    ].join("\n");
    expect(rings([mod(tile, styles)])).toEqual([]);
  });

  it("finds no accent ring next to a picture in the shared components and the files that belong to the look gate", () => {
    const own = (sourceFiles() as Src[]).filter((f) => /^src\/(components|styles|views\/mobile)\//.test(f.path) || f.path === "src/views/kit-view.ts");
    expect(rings(own)).toEqual([]);
  });
});

describe("look gate: no textures", () => {
  const textures = (files: Src[]): string[] => checkTextures(files) as string[];

  it("fails on frosted glass, with or without the webkit prefix, and names the line", () => {
    const glass = textures([mod("<div></div>", ".chip {\n  backdrop-filter: blur(8px);\n}", "src/views/x/chip.ts")]);
    expect(glass).toHaveLength(1);
    expect(glass[0]).toMatch(/^src\/views\/x\/chip\.ts:4: backdrop-filter/);
    expect(textures([mod("<div></div>", ".chip { -webkit-backdrop-filter: blur(4px); }")])).toHaveLength(1);
  });

  it("fails on every repeating gradient outside the allow-list, linear, radial or conic", () => {
    for (const fill of [
      "repeating-linear-gradient(135deg, red 0 1px, transparent 1px 4px)",
      "repeating-radial-gradient(red 0 1px, transparent 1px 3px)",
      "repeating-conic-gradient(red 0 25%, white 0 50%)",
    ]) {
      expect(textures([mod("<i></i>", `.k { background: ${fill}; }`)]), fill).toHaveLength(1);
    }
    expect(
      textures([mod("<i></i>", ".guide { background: repeating-linear-gradient(to right, red 0 4px, transparent 4px 8px); }", "src/views/wall/wall-stage.ts")]),
      "the snap guides are allowed",
    ).toEqual([]);
  });

  it("passes flat fills, a plain linear gradient and the words in a comment", () => {
    expect(
      textures([
        mod(
          "<i></i>",
          "/* no backdrop-filter: blur, no repeating-linear-gradient( here */ .k { background: var(--af-surface-sunken); box-shadow: inset 0 0 0 1px var(--af-line-strong); } .t { background: linear-gradient(90deg, transparent, white); }",
        ),
      ]),
    ).toEqual([]);
  });

  it("finds no frosted glass or stripe fill in src, and no file is pending any more", () => {
    expect(STRIPES_PENDING).toEqual({});
    expect(textures(sourceFiles() as Src[])).toEqual([]);
  });
});

type Rgb = [number, number, number];
/** A synthetic screenshot: white chrome, with `paint` to fill boxes, readable like decodePng's result. */
function shot(width: number, height: number) {
  const px = new Uint8Array(width * height * 3).fill(255);
  return {
    width,
    height,
    at: (x: number, y: number): Rgb => [px[(y * width + x) * 3]!, px[(y * width + x) * 3 + 1]!, px[(y * width + x) * 3 + 2]!],
    paint(x0: number, y0: number, x1: number, y1: number, c: Rgb, step = 1) {
      for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) px.set(c, (y * width + x) * 3);
      return this;
    },
    png(): Buffer {
      const chunk = (type: string, data: Buffer) => {
        const body = Buffer.concat([Buffer.from(type), data]);
        const out = Buffer.alloc(8 + data.length + 4);
        out.writeUInt32BE(data.length, 0);
        body.copy(out, 4);
        out.writeUInt32BE(crc32(body), 8 + data.length);
        return out;
      };
      const head = Buffer.alloc(13);
      head.writeUInt32BE(width, 0);
      head.writeUInt32BE(height, 4);
      head.set([8, 2, 0, 0, 0], 8);
      const raw = Buffer.alloc((width * 3 + 1) * height);
      for (let y = 0; y < height; y++) Buffer.from(px.subarray(y * width * 3, (y + 1) * width * 3)).copy(raw, y * (width * 3 + 1) + 1);
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
    },
  };
}
type Regions = { scale?: number; pictures: number[][]; sheets: number[][] };
const shotFails = (file: string, img: ReturnType<typeof shot>, regions: Regions | null = null): string[] => (checkShot(file, img, regions) as { fails: string[] }).fails;
const CREAM: Rgb = [241, 234, 223]; // #f1eadf
const PHOTO: Rgb = [233, 220, 197]; // a warm beige photograph
const RED: Rgb = [154, 52, 8]; // #9a3408, the delete text

describe("look gate: chrome in screenshots (LABS-LOOK-GATE-PICTURE-REGIONS)", () => {
  // a phone shot whose photo runs edge to edge under the top bar, like the wall at 390
  const edgePhoto = () => shot(390, 844).paint(0, 48, 390, 700, PHOTO);
  const photoBox = { pictures: [[0, 48, 390, 700]], sheets: [] };

  it("reads an edge to edge photo as cream gutter without regions, and leaves exactly its box out with them", () => {
    expect(shotFails("states-frames-w390-light-de.png", edgePhoto()).join("\n")).toMatch(/left gutter: .* cream/);
    expect(shotFails("states-frames-w390-light-de.png", edgePhoto(), photoBox)).toEqual([]);
  });

  it("samples the gutters on the wall route too once the lab recorded its pictures", () => {
    // without regions the old file name rule skips the gutters of the default lab's wall shots
    expect(shotFails("default-wall-w390-light-de.png", edgePhoto())).toEqual([]);
    const strip = edgePhoto().paint(0, 700, 12, 780, CREAM);
    expect(shotFails("default-wall-w390-light-de.png", strip, photoBox).join("\n")).toMatch(/left gutter: .* cream \(#f1eadf/);
  });

  it("still fails on a planted cream chrome strip next to a picture, in the top bar and in the right gutter", () => {
    const top = edgePhoto().paint(0, 0, 390, 48, CREAM);
    expect(shotFails("x-w390-light-de.png", top, photoBox).join("\n")).toMatch(/top bar: 100\.0 % cream/);
    const right = shot(1440, 900).paint(300, 48, 1416, 900, PHOTO).paint(1416, 48, 1440, 900, CREAM);
    expect(shotFails("x-w1440-light-de.png", right, { pictures: [[300, 48, 1416, 900]], sheets: [] }).join("\n")).toMatch(/right gutter: .* cream/);
  });

  it("scales the CSS pixel boxes by the shot's device pixel ratio", () => {
    const img = shot(780, 1688).paint(0, 96, 780, 1400, PHOTO);
    expect(shotFails("x.png", img, { scale: 2, pictures: [[0, 48, 390, 700]], sheets: [] })).toEqual([]);
    expect(shotFails("x.png", img, { scale: 1, pictures: [[0, 48, 390, 700]], sheets: [] }).join("\n")).toMatch(/gutter: .* cream/);
  });

  it("does not read the bottom bar where an open sheet covers it, and does without one or beside one", () => {
    const img = shot(390, 844).paint(0, 788, 390, 844, CREAM);
    expect(shotFails("menu-w390-light-de.png", img, { pictures: [], sheets: [] }).join("\n")).toMatch(/bottom bar: .* cream/);
    expect(shotFails("menu-w390-light-de.png", img, { pictures: [], sheets: [[0, 500, 390, 844]] }).filter((f) => f.includes("bottom bar"))).toEqual([]);
    // a sheet that ends 4 px into the bar leaves the rest of the bar sampled
    expect(shotFails("confirm-w390-light-de.png", img, { pictures: [], sheets: [[0, 419, 390, 792]] }).join("\n")).toMatch(/bottom bar: .* cream/);
  });

  it("ignores the antialiased fringe of red text over white, not a solid fill of the same colour", () => {
    // text strokes: red pixels with a one pixel cream fringe on each side, dense across the bottom bar
    // (the fringes sit on the even columns the gate samples)
    const text = shot(390, 844);
    for (let x = 0; x + 3 <= 390; x += 4) text.paint(x, 788, x + 3, 844, [237, 218, 210]).paint(x + 1, 788, x + 2, 844, RED);
    expect(shotFails("menu-w390-light-de.png", text, { pictures: [], sheets: [] })).toEqual([]);
    const fill = shot(390, 844).paint(0, 788, 390, 844, [237, 218, 210]);
    expect(shotFails("menu-w390-light-de.png", fill, { pictures: [], sheets: [] }).join("\n")).toMatch(/bottom bar: .* cream \(#eddad2/);
  });

  it("uncover cuts the panels of the sheets on top out of the picture boxes, and only those", () => {
    const sheets = [
      [0, 81, 390, 844],
      [0, 480, 390, 844],
    ];
    const raw = {
      scale: 1,
      sheets,
      pictures: [
        { box: [0, 170, 129, 342], under: [0] }, // fully under the first sheet: gone
        { box: [0, 40, 129, 200], under: [0] }, // partly under it: the part above stays
        { box: [16, 801, 44, 837], under: [] }, // a picture in the top sheet: kept whole
        { box: [10, 100, 60, 600], under: [1] }, // under the lower sheet only: cut at its top edge
        { box: [100, 500, 200, 600], under: [] }, // beside nothing: kept
      ],
    };
    expect(uncover(raw)).toEqual({
      scale: 1,
      sheets,
      pictures: [
        [0, 40, 129, 81],
        [16, 801, 44, 837],
        [10, 100, 60, 480],
        [100, 500, 200, 600],
      ],
    });
    // a sheet that covers only the middle of a picture leaves the four sides around it
    expect(uncover({ scale: 1, sheets: [[20, 20, 40, 40]], pictures: [{ box: [0, 0, 60, 60], under: [0] }] }).pictures).toEqual([
      [0, 0, 60, 20],
      [0, 40, 60, 60],
      [0, 20, 20, 40],
      [40, 20, 60, 40],
    ]);
  });

  it("still fails on a cream sheet over pictures it hides (import menu stacked at 390)", () => {
    // the grid columns behind both sheets are hidden and span both gutters past the bottom bar;
    // the lower sheet's panel is planted cream
    const img = shot(390, 844).paint(0, 480, 390, 844, CREAM);
    const grid = [
      [0, 170, 129, 800],
      [261, 170, 390, 800],
    ];
    const raw = {
      scale: 1,
      sheets: [
        [0, 81, 390, 844],
        [0, 480, 390, 844],
      ],
      pictures: grid.map((box) => ({ box, under: [0, 1] })),
    };
    expect(shotFails("import-menu-stacked-w390-light-de.png", img, uncover(raw)).join("\n")).toMatch(/left gutter: .* cream \(#f1eadf/);
    expect(shotFails("import-menu-stacked-w390-light-de.png", shot(390, 844), uncover(raw))).toEqual([]);
  });

  it("checkShots reads the regions a lab wrote next to each shot", () => {
    const dir = mkdtempSync(join(tmpdir(), "look-gate-"));
    try {
      writeFileSync(join(dir, "a-w390-light-de.png"), edgePhoto().png());
      expect((checkShots(dir) as { fails: string[] }).fails.join("\n")).toMatch(/a-w390-light-de\.png left gutter/);
      writeFileSync(join(dir, "a-w390-light-de.regions.json"), JSON.stringify(photoBox));
      const out = checkShots(dir) as { fails: string[]; files: number; withRegions: number };
      expect(out).toMatchObject({ fails: [], files: 1, withRegions: 1 });
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});

describe("gate files", () => {
  // a fresh folder per test: the module cache keys on the path
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(__dirname, "gates-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const gate = (file: string, body: string): void => writeFileSync(join(dir, file), body);
  const run = (): Promise<{ gate: string; fails: string[] }[]> => runGates({ stub: true }, { shotsDir: null }, dir);

  it("calls every gate in name order with the page and the context", async () => {
    gate("b.mjs", 'export default { name: "second", run: (page, ctx) => (page.stub && ctx.shotsDir === null ? [] : ["bad args"]) };');
    gate("a.mjs", 'export default { name: "first", run: () => ["one failure"] };');
    gate("README.md", "not a gate");
    expect(await run()).toEqual([
      { gate: "first", fails: ["one failure"] },
      { gate: "second", fails: [] },
    ]);
  });

  it("fails a throwing gate and a file without run", async () => {
    gate("a.mjs", 'export default { name: "boom", run: () => { throw new Error("no page"); } };');
    gate("b.mjs", "export const x = 1;");
    const [a, b] = await run();
    expect(a!.fails[0]).toMatch(/boom: threw no page/);
    expect(b!.fails[0]).toMatch(/must export \{ name, run/);
  });

  it("runs the shipped gate folder without failures", async () => {
    expect((await runGates(null, { shotsDir: null })).flatMap((g: { fails: string[] }) => g.fails)).toEqual([]);
  });
});

describe("--state-file", () => {
  it("rejects a key that is not a state file key and a file that does not exist", async () => {
    await expect(stateFileEntries("../x")).rejects.toThrow(/a state file key/);
    await expect(stateFileEntries("no-such-state")).rejects.toThrow(/does not exist/);
  });
});
