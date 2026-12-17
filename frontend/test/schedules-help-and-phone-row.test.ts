// @vitest-environment happy-dom
// Schedules: the guide mark ends its sentence, the phone row keeps its summary wide.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AfSleepDayLine } from "../src/views/schedules/day-line";

const read = (p: string): string => readFileSync(join(__dirname, "..", p), "utf8");
describe("schedules: help mark and phone row", () => {
  it("the notice carries its guide mark inside the sentence, not as a row of its own", () => {
    const src = read("src/components/af-notice.ts");
    expect(src).toMatch(/<div class="sentence">\$\{this\.text\}\$\{this\.help \? html`[^<]*<af-help topic=\$\{this\.help\}><\/af-help>` : nothing\}<\/div>/);
    expect(src).not.toContain('<slot name="help">');
    expect(read("src/views/schedules/schedules-view.ts")).toMatch(/<af-notice tone=\$\{tone\} text=\$\{text\} help=\$\{help\}>/);
  });

  it("the phone row spans the summary over the whole width and dims only the picture while paused", () => {
    const css = read("src/views/schedules/schedules-view-styles.ts").replace(/\s+/g, " ");
    expect(css).toMatch(/\.row > \.main \{ grid-column: 1 \/ -1;/);
    expect(css).toMatch(/\.row\.off \.cover \{ opacity: var\(--af-dim-stale\)/);
    expect(css).not.toMatch(/\.row\.off \.main \{/);
  });

  it("a sleep time that is off has quiet words, never a fade over them", () => {
    const css = read("src/views/schedules/sleep-plan-row.ts").replace(/\s+/g, " ");
    expect(css).toMatch(/\.off \.main :is\(b, \.sentence\) \{ color: var\(--af-text-3\); \}/);
    expect(css).not.toContain("--af-dim-stale");
  });

  it("the now line stops above the time labels and a past slot dims its picture only", () => {
    const css = read("src/views/schedules/suggestion.ts").replace(/\s+/g, " ");
    expect(css).toMatch(/\.stem \{[^}]*bottom: calc\(1lh \+ var\(--af-space-1\)\)/);
    expect(css).toMatch(/\.slot\.past \.th \{ opacity: var\(--af-dim-stale\)/);
    expect(css).toMatch(/\.cell\.past \.th \{ opacity: var\(--af-dim-stale\)/);
  });

  it("the Ruhezeiten headline ends its sentence before the guide link", () => {
    expect(read("src/views/schedules/sleep-strings.ts")).toContain('"Noch keine Ruhezeiten."');
  });

  it("an announced empty day draws no second 'nothing planned' sentence", async () => {
    const el = new AfSleepDayLine();
    el.mode = "empty";
    el.announced = true;
    document.body.append(el);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".empty")).toBeNull();
    el.announced = false;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".empty")).not.toBeNull();
    el.remove();
  });

  it("the phone row reserves the control width on title and summary, the editor body clears the header, the section is not the page title", () => {
    const css = read("src/views/schedules/schedules-view-styles.ts").replace(/\s+/g, " ");
    expect(css).toMatch(/\.row > \.main b \{ display: block; padding-inline-end: calc\(var\(--af-control-h\)/);
    expect(css, "the lines under the title use the full width").not.toMatch(/\.row > \.main \.lines \{[^}]*padding-inline-end/);
    expect(css, "notice and button take the page's whole width").toMatch(/\.notes \{ padding-inline: 0;/);
    expect(read("src/views/schedules/editor-styles.ts").replace(/\s+/g, " ")).toMatch(/\.form \{[^}]*padding: var\(--af-sheet-inset\) 0 var\(--af-space-4\)/);
    expect(read("src/views/schedules/sleep-strings.ts")).toContain('"sched.sleep.schedules": ["Deine Diashows"');
  });
});
