import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { findViolations, protectedEndings } from "../scripts/check-components.mjs";

const components = [
  { path: "src/components/af-icon.ts", source: '@customElement("af-icon")\nexport class AfIcon extends AfElement {}' },
  { path: "src/components/af-sheet.ts", source: '@customElement("af-dialog")\nexport class AfDialog extends AfSheet {}' },
];

describe("check-components", () => {
  it("accepts views that only use the shared components", () => {
    const views = [{ path: "src/views/wall/wall-view.ts", source: '@customElement("af-view-wall")\nexport class AfViewWall extends AfElement {}' }];
    expect(findViolations(components, views)).toEqual([]);
  });

  it("flags a view that copies, forks or re-invents a base component", () => {
    const views = [
      { path: "src/views/library/lib-icon.ts", source: '@customElement("lib-icon")\nexport class LibIcon extends AfElement {}' },
      { path: "src/views/frames/frame-picker.ts", source: '@customElement("af-wide-dialog")\nexport class AfWideDialog extends AfDialog {}' },
      { path: "src/views/mobile/m-settings.ts", source: 'customElements.define("af-m-counter", X)' },
      { path: "src/views/mobile/af-icon.ts", source: '@customElement("af-icon")\nclass Copy extends AfElement {}' },
    ];
    const problems: string[] = findViolations(components, views);
    expect(problems.some((p) => p.includes("<lib-icon>"))).toBe(true);
    expect(problems.some((p) => p.includes("forks AfDialog"))).toBe(true);
    expect(problems.some((p) => p.includes("<af-wide-dialog>"))).toBe(true);
    expect(problems.some((p) => p.includes("<af-m-counter>"))).toBe(true);
    expect(problems.some((p) => p.includes("already defines"))).toBe(true);
    expect(problems.some((p) => p.includes("copies the file af-icon.ts"))).toBe(true);
  });

  it("flags a renamed copy of a real component by its content and tag ending", () => {
    const dir = join(__dirname, "../src/components");
    const real = readdirSync(dir).map((name) => ({ path: `src/components/${name}`, source: readFileSync(join(dir, name), "utf8") }));
    const rename = (name: string, prefix: string, classPrefix: string) =>
      readFileSync(join(dir, name), "utf8")
        .replace(/(["'`])af-([a-z0-9-]+)\1/g, `$1${prefix}-$2$1`)
        .replace(/\bAf([A-Z]\w*)/g, `${classPrefix}$1`);
    const views = [
      { path: "src/views/library/lib-delivery-progress.ts", source: rename("af-delivery-progress.ts", "lib", "Lib") },
      { path: "src/views/mobile/m-page-header.ts", source: rename("af-page-header.ts", "m", "M") },
    ];
    const problems: string[] = findViolations(real, views);
    expect(problems.some((p) => p.startsWith("src/views/library/lib-delivery-progress.ts: repeats") && p.includes("af-delivery-progress.ts"))).toBe(true);
    expect(problems.some((p) => p.startsWith("src/views/mobile/m-page-header.ts: repeats") && p.includes("af-page-header.ts"))).toBe(true);
    expect(problems.some((p) => p.includes("<lib-delivery-progress>"))).toBe(true);
    expect(problems.some((p) => p.includes("<m-page-header>"))).toBe(true);
  });

  it("protects every component tag ending, not only a hand-written list", () => {
    const views = ["lib-btn", "m-progress", "lib-image", "m-nav", "lib-toolbar"].map((tag) => ({
      path: `src/views/x/${tag}.ts`,
      source: `@customElement("${tag}")\nexport class X extends AfElement {}`,
    }));
    const real = [
      { path: "src/components/af-delivery-progress.ts", source: '@customElement("af-delivery-progress")' },
      { path: "src/components/af-image.ts", source: '@customElement("af-image")' },
      { path: "src/components/af-bottom-nav.ts", source: '@customElement("af-bottom-nav")' },
      { path: "src/components/af-toolbar.ts", source: '@customElement("af-toolbar")' },
    ];
    const problems: string[] = findViolations(real, views);
    for (const tag of ["lib-btn", "m-progress", "lib-image", "m-nav", "lib-toolbar"]) expect(problems.some((p) => p.includes(`<${tag}>`))).toBe(true);
  });

  it("flags a raw search input in a view, the shared af-field search variant passes", () => {
    const raw = 'html`<input class="search" @input=${(e: Event) => this.on(e)} type="search" />`';
    const views = [
      { path: "src/views/library/library-view.ts", source: raw },
      { path: "src/views/frames/activity.ts", source: 'html`<af-field variant="search" label="Suchen"></af-field>`' },
    ];
    const problems: string[] = findViolations(components, views);
    expect(problems).toEqual([expect.stringContaining('src/views/library/library-view.ts: draws a raw <input type="search">')]);
  });
});

describe("generic last words", () => {
  it("protects af-progress-line by its full name, not every tag ending in line", () => {
    const endings = protectedEndings(["af-progress-line", "af-button"]);
    expect(endings.has("progress-line")).toBe(true);
    expect(endings.has("line")).toBe(false);
    expect(endings.has("button")).toBe(true);
  });

  it("protects af-entity-picker by its full name, so a frame picker of a view stays allowed", () => {
    const endings = protectedEndings(["af-entity-picker", "af-month"]);
    expect(endings.has("entity-picker")).toBe(true);
    expect(endings.has("picker")).toBe(false);
    expect(endings.has("month")).toBe(true);
  });
});
