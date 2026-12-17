// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { historyRig } from "./history-rig";

const BASE = "/artframe-studio";
const LOG = `${BASE}/activity/AA1`;
const FIRST = `${LOG}?delivery=d1`;
const SECOND = `${LOG}?delivery=d2`;

interface ShellProbe {
  route: { prefix: string; path: string };
  path: string;
  shownRoute: unknown;
  parsed: { path: string; query: Record<string, string> };
  willUpdate(changed: Map<string, unknown>): void;
}

let rig: ReturnType<typeof historyRig> | null = null;
afterEach(() => {
  rig?.dispose();
  rig = null;
});

/** A detached shell on `start`; the outlet counts how often the page is scrolled to its top. */
function shell(start: string) {
  const panel = new ArtframeStudioPanel();
  const p = panel as unknown as ShellProbe;
  const scrolled = vi.fn();
  Object.defineProperty(panel, "outlet", { get: () => ({ activeView: null, scrollActiveToTop: scrolled }) });
  const follow = (): void => {
    p.route = { prefix: BASE, path: location.pathname.slice(BASE.length) + location.search };
    p.willUpdate(new Map([["route", undefined]]));
    p.shownRoute = p.parsed;
  };
  rig = historyRig(start, follow);
  follow();
  return { panel, p, scrolled, rig };
}

describe("choosing the page that is already shown", () => {
  it("scrolls to the top and writes no history entry for the same page and query", () => {
    const s = shell(FIRST);
    s.panel.navigate(FIRST);
    expect(s.scrolled).toHaveBeenCalledTimes(1);
    expect(s.rig.list()).toEqual([`> ${FIRST}`]);
  });

  it("opens another job of the same frame's log by its own address", () => {
    const s = shell(LOG);
    s.panel.navigate(FIRST);
    expect(s.p.path).toBe("/activity/AA1?delivery=d1");
    s.panel.navigate(SECOND);
    expect(s.p.parsed.query).toEqual({ delivery: "d2" });
    expect(s.rig.list()).toEqual([LOG, FIRST, `> ${SECOND}`]);
    expect(s.scrolled).not.toHaveBeenCalled();
  });
});
