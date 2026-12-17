// @vitest-environment happy-dom
// The Diashows page leaves its editor through the shell's route guard: another row, a link and the browser's back
// ask the discard question while the draft has changes, and go at once while it has none.
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { setLanguage } from "../src/i18n";
import { parseRoute } from "../src/nav";
import { chooseOften, editorOf, mount, q, settle } from "./support/schedules-editor-mount";

const EDITING = "/schedules/rot-1";

interface ShellProbe {
  path: string;
  route: { prefix: string; path: string };
  shownRoute: unknown;
  willUpdate(changed: Map<string, unknown>): void;
}

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  history.replaceState(null, "", "/");
});

const asks = (el: LitElement): boolean => (q<HTMLElement & { open: boolean }>(el, "af-confirm")?.open ?? false) === true;
/** The answer buttons of the discard question: "Verwerfen" is the dialog's confirm, "Weiter bearbeiten" its cancel. */
const answer = async (el: LitElement, event: "af-confirm" | "af-cancel"): Promise<void> => {
  q(el, "af-confirm")!.dispatchEvent(new CustomEvent(event));
  await settle(el);
};

/** The shell showing the schedules page as its active view, on the editor of a slideshow that has `changes`. */
async function shell(changes: boolean) {
  history.replaceState(null, "", `/artframe-studio${EDITING}`);
  const { view } = await mount("default", { path: EDITING });
  const editor = editorOf(view);
  await settle(editor);
  if (changes) await chooseOften(editor, 60);
  const panel = new ArtframeStudioPanel();
  Object.defineProperty(panel, "outlet", { get: () => ({ activeView: view }) });
  Object.defineProperty(view, "basePath", { value: "/artframe-studio" });
  const p = panel as unknown as ShellProbe;
  p.path = EDITING;
  p.shownRoute = parseRoute(EDITING);
  // a link, a row or the sheet's close reach the shell as `af-navigate`, as in the app
  view.addEventListener("af-navigate", (e) => panel.navigate((e as CustomEvent<string>).detail));
  const handOver = (next: string): void => {
    p.route = { prefix: "/artframe-studio", path: next };
    p.willUpdate(new Map([["route", undefined]]));
  };
  return { panel, p, editor, handOver };
}

describe("schedules page, leaving the editor", () => {
  it("switching rows while dirty asks first", async () => {
    const s = await shell(true);
    s.panel.navigate("/artframe-studio/schedules/rot-2");
    await settle(s.editor);
    expect(asks(s.editor)).toBe(true);
    expect(s.p.path).toBe(EDITING);
    await answer(s.editor, "af-cancel");
    expect(asks(s.editor)).toBe(false);
    expect(s.p.path).toBe(EDITING);
    s.panel.navigate("/artframe-studio/schedules/rot-2");
    await settle(s.editor);
    await answer(s.editor, "af-confirm");
    expect(s.p.path).toBe("/schedules/rot-2");
    expect(asks(s.editor)).toBe(false);
  });

  it("switching rows without changes goes at once", async () => {
    const s = await shell(false);
    s.panel.navigate("/artframe-studio/schedules/rot-2");
    await settle(s.editor);
    expect(asks(s.editor)).toBe(false);
    expect(s.p.path).toBe("/schedules/rot-2");
  });

  it("back while dirty asks and restores the url", async () => {
    const s = await shell(true);
    const navigate = vi.spyOn(s.panel, "navigate");
    history.replaceState(null, "", "/artframe-studio/schedules");
    s.handOver("/schedules");
    await settle(s.editor);
    expect(asks(s.editor)).toBe(true);
    expect(s.p.path).toBe(EDITING);
    expect(location.pathname).toBe(`/artframe-studio${EDITING}`);
    await answer(s.editor, "af-cancel");
    expect(navigate).not.toHaveBeenCalled();
    expect(location.pathname).toBe(`/artframe-studio${EDITING}`);
    history.replaceState(null, "", "/artframe-studio/schedules");
    s.handOver("/schedules");
    await settle(s.editor);
    await answer(s.editor, "af-confirm");
    expect(navigate).toHaveBeenCalledWith("/artframe-studio/schedules", "back");
  });

  it("back while clean leaves at once", async () => {
    const s = await shell(false);
    history.replaceState(null, "", "/artframe-studio/schedules");
    s.handOver("/schedules");
    await settle(s.editor);
    expect(asks(s.editor)).toBe(false);
    expect(s.p.path).toBe("/schedules");
  });

  it("closing the sheet asks once and then leaves without asking again", async () => {
    const s = await shell(true);
    q<HTMLElement>(q(s.editor, "af-sheet")!, ".close")!.click();
    await settle(s.editor);
    expect(asks(s.editor)).toBe(true);
    await answer(s.editor, "af-confirm");
    expect(asks(s.editor)).toBe(false);
    expect(s.p.path).toBe("/schedules");
  });

  it("the editor's own address is no leaving", async () => {
    const s = await shell(true);
    s.panel.navigate(`/artframe-studio${EDITING}?x=1`);
    await settle(s.editor);
    expect(asks(s.editor)).toBe(false);
  });
});
