// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import "../src/components/af-fields";
import type { AfField } from "../src/components/af-fields";

const src = (p: string): string => readFileSync(join(__dirname, "../src", p), "utf8");
const tokens = src("styles/tokens.css");

describe("library fields and tokens", () => {
  it("af-field passes maxlength and the accessible name to its input", async () => {
    const f = document.createElement("af-field") as AfField;
    f.setAttribute("variant", "inline");
    f.setAttribute("maxlength", "60");
    f.setAttribute("aria-name", "Rename");
    document.body.append(f);
    await f.updateComplete;
    const input = f.shadowRoot!.querySelector("input")!;
    expect(input.getAttribute("maxlength")).toBe("60");
    expect(input.getAttribute("aria-label")).toBe("Rename");
    f.remove();
  });

  it("the two album name fields keep the 60 character limit and a name", () => {
    const rail = src("views/library/lib-rail.ts");
    const view = src("views/library/library-view.ts");
    expect(rail.match(/<af-field class="edit"[^>]*maxlength="60"[^>]*aria-name=|<af-field class="edit"[^>]*aria-name=[^>]*maxlength="60"/g)).toHaveLength(1);
    expect(view).toMatch(/<af-field\s+autofocus\s+label=\$\{t\("lib\.album\.newName"\)\}[^>]*maxlength="60"/);
  });

  it("the viewer title rename field keeps its accessible name", () => {
    expect(src("views/library/lib-viewer.ts")).toMatch(/<af-field\s+class="title"[^>]*aria-name=\$\{t\("lib\.viewer\.rename"\)\}/);
  });

  it("the selection bar keeps the 6, 12 and 24 percent layers by meaning, not the toast tokens", () => {
    const view = src("views/library/library-view.ts");
    const styles = src("views/library/library-view-styles.ts");
    // the actions are af-button inverse: the hover and pressed layers live in the component, by the same tokens
    expect(view).toMatch(/<af-button inverse /);
    expect(view + styles).not.toMatch(/\.inv\b/);
    expect(styles).toMatch(/\.sep \{[^}]*var\(--af-inverse-rule\)/);
    expect(tokens).toMatch(/--af-inverse-hover:[^;]*--af-state-hover-opacity/);
    expect(tokens).toMatch(/--af-inverse-pressed:[^;]*--af-state-pressed-opacity/);
    expect(tokens).toMatch(/--af-inverse-rule:[^;]*24%/);
  });

  it("the viewer grabber stays 36 px and the search field 360 px at every touch size", () => {
    expect(src("views/library/lib-viewer.ts")).toContain("<af-resize-handle expandable");
    expect(src("components/af-resize-handle.ts")).toMatch(/width: var\(--af-grabber-w\)/);
    expect(tokens).toMatch(/--af-grabber-w: 36px/);
    expect(src("views/library/library-view-styles.ts")).toMatch(/\.search \{[^}]*max-width: var\(--af-search-max\)/);
    expect(tokens).toMatch(/--af-search-max: 360px/);
  });
});
