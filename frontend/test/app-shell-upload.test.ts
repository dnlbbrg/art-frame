// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";

/** A detached shell on one section, with its router outlet and file input replaced by probes. */
function shell(section: string, activeTag = "af-view-library", isAdmin = true) {
  const panel = new ArtframeStudioPanel();
  (panel.store as unknown as { set(p: object): void }).set({ isAdmin });
  const view = document.createElement(activeTag);
  let shellPicker = 0;
  const viewUploads: Event[] = [];
  view.addEventListener("af-upload", (e) => viewUploads.push(e));
  Object.defineProperty(panel, "outlet", { get: () => ({ activeView: view }) });
  Object.defineProperty(panel, "parsed", { get: () => ({ section, params: [] }) });
  Object.defineProperty(panel, "fileInput", { get: () => ({ click: () => (shellPicker += 1) }) });
  const dropTarget = (types: string[]) => {
    (panel.store as unknown as { set(p: object): void }).set({ status: "ready" });
    return (panel as unknown as { dropTarget(e: unknown): boolean }).dropTarget({ dataTransfer: { types } });
  };
  const start = () => (panel as unknown as { startUpload(): void }).startUpload();
  return { start, dropTarget, picker: () => shellPicker, viewUploads };
}

describe("app shell upload", () => {
  it("hands the toolbar upload to the library view, which uploads into its own queue and album", () => {
    const s = shell("library");
    s.start();
    expect(s.viewUploads.length).toBe(1);
    expect(s.picker()).toBe(0);
  });

  it("opens the shell's own picker on every other view", () => {
    const s = shell("wall");
    s.start();
    expect(s.viewUploads.length).toBe(0);
    expect(s.picker()).toBe(1);
  });

  it("never hands the upload to a page the outlet has not committed yet", () => {
    const s = shell("library", "af-view-wall");
    s.start();
    expect(s.viewUploads.length).toBe(0);
    expect(s.picker()).toBe(1);
  });

  it("does nothing for a member: no shell picker, no library hand-off (admin only)", () => {
    for (const section of ["library", "wall"]) {
      const s = shell(section, "af-view-library", false);
      s.start();
      expect(s.viewUploads.length).toBe(0);
      expect(s.picker()).toBe(0);
    }
  });

  it("takes a dragged file only for an admin, so a member gets no drop overlay", () => {
    expect(shell("wall").dropTarget(["Files"])).toBe(true);
    expect(shell("wall", "af-view-library", false).dropTarget(["Files"])).toBe(false);
  });
});
