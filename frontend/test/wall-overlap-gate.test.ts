/**
 * The lab's text overlap gate (lab/lab-common.mjs inspect) counts only text that is painted. Wall labels rest at
 * opacity 0 on their host (af-wall-label) while their spans keep opacity 1; the gate read those 156 resting labels
 * of the wall run as overlaps.
 */
import { Window } from "happy-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error plain ESM lab module without types
import { inspect } from "../lab/lab-common.mjs";

// The lab module resolves file paths on import, so this runs in node with a happy-dom window of its own as the page.
let win: Window;
const page = globalThis as unknown as Record<string, unknown>;
beforeEach(() => {
  win = new Window();
  Object.assign(page, { document: win.document, getComputedStyle: win.getComputedStyle.bind(win), Element: win.Element });
});

const RECT = { left: 10, top: 10, right: 110, bottom: 30, width: 100, height: 20, x: 10, y: 10, toJSON: () => ({}) } as DOMRect;

afterEach(async () => {
  vi.restoreAllMocks();
  await win.happyDOM.close();
  for (const key of ["document", "getComputedStyle", "Element"]) delete page[key];
});

/** Two labels on the same spot, each a host with an own shadow tree holding its name, like af-wall-label. */
function panelWithLabels(hostOpacity: string): void {
  const document = win.document as unknown as Document;
  const panel = document.createElement("artframe-studio-panel");
  const shadow = panel.attachShadow({ mode: "open" });
  for (const name of ["Sofa", "Flur"]) {
    const label = document.createElement("x-label");
    label.style.opacity = hostOpacity;
    const inner = label.attachShadow({ mode: "open" });
    const span = document.createElement("span");
    span.className = "name";
    // the span itself is fully opaque, as in af-wall-label: only its host fades
    span.style.opacity = "1";
    span.textContent = name;
    inner.append(span);
    shadow.append(label);
  }
  document.body.append(panel);
  vi.spyOn(win.Element.prototype, "getBoundingClientRect").mockReturnValue(RECT as never);
  vi.spyOn(win.Range.prototype, "getBoundingClientRect").mockReturnValue(RECT as never);
  // the gate compares text line by line
  vi.spyOn(win.Range.prototype, "getClientRects").mockReturnValue([RECT] as never);
}

describe("lab overlap gate", () => {
  it("still reports two painted labels on top of each other", () => {
    panelWithLabels("1");
    const { problems } = inspect() as { problems: { overlap: string[] } };
    expect(problems.overlap).toEqual(['span.name "Sofa" x span.name "Flur"']);
  });

  it("ignores text under a host faded to opacity 0 (a wall label at rest)", () => {
    panelWithLabels("0");
    const { problems } = inspect() as { problems: { overlap: string[] } };
    expect(problems.overlap).toEqual([]);
  });
});
