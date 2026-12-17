// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { NavigateEvent } from "../src/events";
import { withFrom } from "../src/return-path";
import { historyRig } from "./history-rig";

const BASE = "/artframe-studio";
const WALL = `${BASE}/wall`;
const FRAME = `${BASE}/frames/AA1`;
const PICTURE = withFrom(`${BASE}/library/image/img-1`, "/frames/AA1");
const NEXT = withFrom(`${BASE}/library/image/img-2`, "/frames/AA1");
const STUDIO = withFrom(`${BASE}/library/image/img-1/studio`, "/frames/AA1");

interface ShellProbe {
  route: { prefix: string; path: string };
  path: string;
  shownRoute: unknown;
  parsed: { path: string };
  willUpdate(changed: Map<string, unknown>): void;
  onNavigateEvent(e: Event): void;
}

let rig: ReturnType<typeof historyRig> | null = null;
afterEach(() => {
  rig?.dispose();
  rig = null;
});

/** A detached shell on `start` inside Home Assistant: its router hands every new address over as the route. */
function shell(start: string, guard: () => Promise<boolean> | null = () => null) {
  const panel = new ArtframeStudioPanel();
  const p = panel as unknown as ShellProbe;
  Object.defineProperty(panel, "outlet", { get: () => ({ activeView: { leaveGuard: () => guard() }, scrollActiveToTop: () => undefined }) });
  const follow = (): void => {
    p.route = { prefix: BASE, path: location.pathname.slice(BASE.length) };
    p.willUpdate(new Map([["route", undefined]]));
    p.shownRoute = p.parsed;
  };
  rig = historyRig(start, follow);
  follow();
  const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 10));
  return { panel, p, settled, rig };
}

describe("closing a layer in the browser history", () => {
  it("steps back when the entry before is exactly the target, so back never opens the closed page again", async () => {
    const s = shell(FRAME);
    s.panel.navigate(PICTURE);
    s.panel.navigate(FRAME, "back");
    await s.settled();
    expect(s.rig.list()).toEqual([`> ${FRAME}`, PICTURE]);
    expect(s.p.path).toBe("/frames/AA1");
  });

  it("navigates when another page stands before it", async () => {
    const s = shell(WALL);
    s.panel.navigate(PICTURE);
    s.panel.navigate(FRAME, "back");
    await s.settled();
    expect(s.rig.back).not.toHaveBeenCalled();
    expect(s.rig.list()).toEqual([WALL, PICTURE, `> ${FRAME}`]);
  });

  it("leaving a page that is gone takes its entry over when there is no step back to the target", async () => {
    const s = shell(WALL);
    s.panel.navigate(PICTURE);
    s.panel.navigate(FRAME, "leave");
    expect(s.rig.list()).toEqual([WALL, `> ${FRAME}`]);
    expect(s.p.path).toBe("/frames/AA1");
  });

  it("the next picture takes the entry over and still knows the page before it", async () => {
    const s = shell(FRAME);
    s.panel.navigate(PICTURE);
    s.panel.navigate(NEXT, "replace");
    expect(s.rig.list()).toEqual([FRAME, `> ${NEXT}`]);
    s.panel.navigate(FRAME, "back");
    await s.settled();
    expect(s.rig.list()).toEqual([`> ${FRAME}`, NEXT]);
  });

  it("a second Escape before the browser arrived does not step twice, a link waits for the first step", async () => {
    const s = shell(WALL);
    s.panel.navigate(FRAME);
    s.panel.navigate(PICTURE);
    s.panel.navigate(FRAME, "back");
    s.panel.navigate(FRAME, "back");
    s.panel.navigate(`${BASE}/settings`);
    await s.settled();
    expect(s.rig.back).toHaveBeenCalledTimes(1);
    expect(s.rig.list()).toEqual([WALL, FRAME, `> ${BASE}/settings`]);
  });

  it("goes to the target when the step back ends on another page", async () => {
    const s = shell(FRAME);
    s.panel.navigate(PICTURE);
    // Home Assistant replaced the entry under the panel: what the state remembers no longer holds
    history.replaceState({ ...(history.state as object), afPrev: WALL }, "");
    s.panel.navigate(WALL, "back");
    await s.settled();
    expect(s.rig.list()).toEqual([`> ${WALL}`, PICTURE]);
  });

  it("a step back that never arrives becomes a plain navigation", async () => {
    vi.useFakeTimers();
    try {
      const s = shell(FRAME);
      s.panel.navigate(PICTURE);
      s.rig.back.mockImplementation(() => undefined);
      s.panel.navigate(FRAME, "back");
      await vi.advanceTimersByTimeAsync(1_500);
      expect(s.p.path).toBe("/frames/AA1");
      expect(s.rig.list()).toEqual([FRAME, `> ${FRAME}`]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("browser back out of an unsaved edit still asks; after yes the entry is the wanted page, not a copy of it", async () => {
    let dirty = true;
    const asked = vi.fn();
    const s = shell(PICTURE, () => {
      if (!dirty) return null;
      asked();
      return Promise.resolve().then(() => {
        dirty = false;
        return true;
      });
    });
    dirty = false;
    s.panel.navigate(STUDIO);
    dirty = true;
    await s.rig.goBack();
    await s.settled();
    expect(asked).toHaveBeenCalledTimes(1);
    expect(s.rig.list()).toEqual([`> ${PICTURE}`, STUDIO]);
    expect(s.p.path).toBe("/library/image/img-1");
  });

  it("an unsaved edit holds a step back as well, and no stays where it is", async () => {
    let dirty = false;
    const s = shell(PICTURE, () => (dirty ? Promise.resolve(false) : null));
    s.panel.navigate(STUDIO);
    dirty = true;
    s.panel.navigate(PICTURE, "leave");
    await s.settled();
    expect(s.rig.list()).toEqual([PICTURE, `> ${STUDIO}`]);
  });

  it("outside the panel's address (standalone) every mode only switches the page", () => {
    const s = shell("/");
    const before = s.rig.list();
    for (const mode of ["push", "replace", "back", "leave"] as const) {
      s.panel.navigate(PICTURE, mode);
      expect(s.p.path).toBe(PICTURE.slice(BASE.length));
      s.panel.navigate(FRAME, mode);
      expect(s.p.path).toBe("/frames/AA1");
    }
    expect(s.rig.list()).toEqual(before);
  });

  it("takes the mode from the view's event; a plain event is a new entry", () => {
    const s = shell(FRAME);
    const navigate = vi.spyOn(s.panel, "navigate").mockImplementation(() => undefined);
    s.p.onNavigateEvent(new NavigateEvent(PICTURE, "replace"));
    s.p.onNavigateEvent(new CustomEvent("af-navigate", { detail: FRAME }));
    expect(navigate.mock.calls).toEqual([
      [PICTURE, "replace"],
      [FRAME, undefined],
    ]);
  });
});
