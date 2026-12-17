// @vitest-environment happy-dom
// The Diashows list rows: the open slideshow is marked, the rows hang by the row inset, the menu says Bearbeiten with a
// pencil, and the hover layer belongs to the whole row.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { mount, q, qa } from "./support/schedules-editor-mount";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

const css = readFileSync(join(__dirname, "../src/views/schedules/schedules-view-styles.ts"), "utf8").replace(/\s+/g, " ");
const marked = (view: Element): string[] => qa(view, ".row").flatMap((r) => (r.querySelector("af-list-item.main")!.hasAttribute("selected") ? [r.getAttribute("data-id")!] : []));

describe("slideshow row marks", () => {
  it("marks no row while no editor is open", async () => {
    const { view } = await mount("default");
    expect(marked(view)).toEqual([]);
  });

  it("marks the row whose editor is open for an admin, and only that row", async () => {
    const first = (await mount("default")).store.state.rotations[0]!.id;
    document.body.innerHTML = "";
    const { view } = await mount("default", { path: `/schedules/${first}` });
    expect(marked(view)).toEqual([first]);
    expect(qa(view, ".row")).toHaveLength(2);
  });

  it("marks no row for a new slideshow", async () => {
    const { view } = await mount("default", { path: "/schedules/new" });
    expect(marked(view)).toEqual([]);
  });

  it("calls the first menu item Bearbeiten with the pencil, never the move cross", async () => {
    const { view } = await mount("default");
    const items = q<HTMLElement & { items: { id: string; label: string; icon: string }[] }>(view, ".row af-menu")!.items;
    expect(items[0]).toMatchObject({ id: "edit", label: "Bearbeiten", icon: "pencil" });
  });
});

describe("slideshow row layout", () => {
  it("hangs each row by the row inset so its picture stands on the page edge and the divider stays there", () => {
    expect(css).toMatch(/\.row > \.main \{ margin-inline-start: calc\(-1 \* var\(--af-row-inset\)\);/);
    expect(css).toMatch(/\.row \{[^}]*border-bottom: var\(--af-border\);/);
  });

  it("starts the notes under the title text and, on a phone, on the picture edge", () => {
    expect(css).toMatch(/\.notes \{[^}]*padding: 0 0 var\(--af-space-3\) calc\(var\(--af-thumb-sm\) \+ var\(--af-lead-gap\)\);/);
    expect(css).toMatch(/\.notes \{ padding-inline: 0; \}/);
  });

  it("draws one hover layer over the whole row from the list item, and none under its text column alone", () => {
    expect(css).toMatch(/\.row > \.main \{[^}]*--af-layer-hover: transparent;/);
    expect(css).toMatch(/\.row > \.main::after \{ content: ""; position: absolute; inset: 0 0 0 calc\(-1 \* var\(--af-row-inset\)\);/);
    expect(css).toMatch(/\.row:hover > \.main::after \{ background-color: var\(--_hover\); \}/);
  });
});
