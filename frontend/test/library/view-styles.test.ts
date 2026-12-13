// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import "../../src/views/library/strings";

let styles: unknown;
beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  styles = (await import("../../src/views/library/library-view")).AfViewLibrary.styles;
});

const css = (): string =>
  ([styles].flat(Infinity) as { cssText?: string }[])
    .map((s) => s.cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

describe("library view styles", () => {
  it("keeps the two hidden file inputs out of the layout, so they never end the page", () => {
    const rule = /\.sr \{([^{}]*)\}/.exec(css())?.[1] ?? "";
    expect(rule).toMatch(/position: absolute/);
    expect(rule).toMatch(/clip: rect\(0 0 0 0\)/);
  });

  it("sizes the wide selection bar and the rail from tokens", () => {
    expect(css()).toMatch(/grid-template-columns: var\(--af-rail\) minmax\(0, 1fr\)/);
    expect(css()).toMatch(/\.selbar \{[^{}]*height: var\(--af-toolbar-h\)/);
  });

  it("lets the wide selection bar grow to its labels and never shrinks its actions", () => {
    expect(css()).toMatch(/\.selbar \{[^{}]*width: max-content/);
    expect(css()).toMatch(/\.selbar \{[^{}]*max-width: calc\(100vw - 2 \* var\(--af-space-6\)\)/);
    expect(css()).toMatch(/\.selbar af-button \{[^{}]*flex: none/);
  });
});
