// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { LitElement, html } from "lit";
import {
  CUT_IN,
  HANDOFF,
  HANDOFF_LEVEL,
  PUSH_SLIDE,
  THROUGH_IN,
  THROUGH_OUT,
  WAIT_DIM,
  endOpacity,
  fadeOutFraction,
  handoffOf,
  holdStyle,
  planTransition,
  runRole,
  willChangeOf,
  type PlanOptions,
  type Track,
} from "../src/components/outlet-engine";
import { AfRouterOutlet as AfRouterOutletClass, blockTree, type AfRouterOutlet } from "../src/components/af-router-outlet";
import { baseStyles } from "../src/styles/base";
import type { NavDirection } from "../src/nav";
import { DUR, EASE } from "../src/styles/motion";

/** Linear interpolation of one property of a track at `ms` (easing ignored: enough for where a value is held). */
function valueAt(track: Track, prop: "opacity" | "transform", ms: number): unknown {
  const n = track.keyframes.length;
  const frames = track.keyframes.map((k, i) => ({ ...k, offset: (k.offset as number | undefined) ?? (n > 1 ? i / (n - 1) : 0) })).filter((k) => prop in k) as (Record<string, unknown> & {
    offset: number;
  })[];
  if (!frames.length) return undefined;
  const p = Math.min(1, Math.max(0, ms / track.duration));
  let a = frames[0]!;
  let b = frames.at(-1)!;
  for (let i = 0; i < frames.length - 1; i += 1) {
    if (p >= frames[i]!.offset && p <= frames[i + 1]!.offset) {
      a = frames[i]!;
      b = frames[i + 1]!;
      break;
    }
  }
  if (prop !== "opacity") return p < b.offset ? a[prop] : b[prop];
  const span = b.offset - a.offset;
  const k = span ? (p - a.offset) / span : 1;
  return (a.opacity as number) + ((b.opacity as number) - (a.opacity as number)) * k;
}

const opacityTrack = (tracks: Track[]): Track | undefined => tracks.find((t) => t.keyframes.some((k) => "opacity" in k));
const slideTrack = (tracks: Track[]): Track | undefined => tracks.find((t) => t.keyframes.some((k) => "transform" in k && k.transform !== "none"));
const total = (tracks: Track[]): number => Math.max(0, ...tracks.map((t) => t.duration));
/** Visible weight of the weaker page at `ms` (0: one page only; 0.5: an even cross-fade). */
const ghostAt = (inc: Track | undefined, out: Track | undefined, ms: number): number => {
  const a = inc ? (valueAt(inc, "opacity", ms) as number) : 1;
  const b = out ? (valueAt(out, "opacity", ms) as number) : 1;
  return Math.min(a, (1 - a) * b);
};
/** The same for two transparent layers over the outlet's ground: nothing of the old page is covered. */
const clearGhostAt = (inc: Track, out: Track, ms: number): number => Math.min(valueAt(inc, "opacity", ms) as number, valueAt(out, "opacity", ms) as number);
/** The outgoing fade with its EASE.std curve applied (valueAt interpolates linearly between keyframes). */
const easedOutAt = (out: Track, ms: number): number => {
  const end = (out.keyframes[1]!.offset as number) * out.duration;
  if (ms >= end) return 0;
  // invert the curve's x numerically: the share of the fade that has passed at `ms`
  const x = ms / end;
  let lo = 0;
  let hi = 1;
  const bez = (a: number, b: number, t: number) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (bez(0.25, 0.5, mid) < x) lo = mid;
    else hi = mid;
  }
  return 1 - bez(1, 1, hi);
};

const SIBLINGS: NavDirection[] = ["forward", "back", "replace"];
const ALL: NavDirection[] = ["forward", "back", "push", "pop", "replace"];
const SIZES: [string, PlanOptions][] = [
  ["wide", {}],
  ["narrow", { narrow: true }],
  ["low end", { lowEnd: true }],
  ["narrow low end", { narrow: true, lowEnd: true }],
  ["narrow reduced", { narrow: true, reduced: true }],
];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe.each(SIZES)("page change plans (%s)", (_name, opts) => {
  const k = opts.lowEnd ? 0.8 : 1;
  const handoff = Math.round((opts.narrow ? HANDOFF.narrow : HANDOFF.wide) * k);
  const outFade = Math.round((opts.narrow ? THROUGH_OUT.narrow : THROUGH_OUT.wide) * k);
  const container = !!opts.narrow && !opts.lowEnd && !opts.reduced;

  /**
   * The change on every size: the old page is gone in the frame the new one shows, the new one is
   * readable in it (a wide fade-through would dip the panel to the
   * ground between the two pages). A wide panel dims the old page while it waits for the new one.
   */
  const expectCut = (direction: NavDirection, skeleton: boolean): void => {
    const plan = planTransition(direction, { ...opts, skeleton });
    expect(plan.incoming.z).toBeGreaterThan(plan.outgoing.z);
    expect(handoffOf(plan.incoming), "no wait for the old page").toBe(0);
    const inc = opacityTrack(plan.incoming.tracks);
    if (skeleton && opts.narrow) expect(inc, "a phone's skeleton shows whole at once").toBeUndefined();
    else {
      const from = opts.narrow ? CUT_IN.from.narrow : CUT_IN.from.wide;
      expect(valueAt(inc!, "opacity", 0), "readable in its first frame").toBe(from);
      expect(from).toBeGreaterThanOrEqual(0.4);
      expect(inc!.duration).toBe(Math.round(CUT_IN.ms * k));
      expect(valueAt(inc!, "opacity", inc!.duration)).toBe(1);
    }
    const out = opacityTrack(plan.outgoing.tracks)!;
    expect(valueAt(out, "opacity", 0), "the old page leaves in that frame").toBe(0);
    expect(valueAt(out, "opacity", out.duration)).toBe(0);
    expect(endOpacity(plan.outgoing), "and rests at 0 under its animation").toBe(0);
    expect(out.duration, "and stays gone until the change ends").toBeGreaterThanOrEqual(total(plan.incoming.tracks));
    expect(
      plan.outgoing.tracks.flatMap((t) => t.keyframes).some((kf) => "transform" in kf),
      "the old page does not move",
    ).toBe(false);
    // never two pages at once: the ghost of every sampled ms is 0
    for (let ms = 0; ms <= out.duration; ms += 2) expect(ghostAt(inc, out, ms), `${ms} ms`).toBe(0);
    if (opts.narrow) expect(plan.outgoing.wait, "a phone never waits").toBeUndefined();
    else {
      const wait = plan.outgoing.wait!;
      expect(wait).toHaveLength(1);
      expect(valueAt(wait[0]!, "opacity", 0)).toBe(1);
      expect(valueAt(wait[0]!, "opacity", wait[0]!.duration), "dims, never fades to the ground").toBe(WAIT_DIM);
      expect(WAIT_DIM).toBeGreaterThanOrEqual(0.7);
      expect(wait[0]!.duration).toBe(outFade);
    }
  };

  it.each(
    SIBLINGS.flatMap(
      (d) =>
        [
          [d, false],
          [d, true],
        ] as const,
    ),
  )("%s (skeleton %s) shows the new page in the frame the old one leaves", (direction, skeleton) => {
    expectCut(direction, skeleton);
    expect(planTransition(direction, { ...opts, skeleton }).incoming.solid).toBeFalsy();
  });

  it("forward and back come from opposite sides, replace does not slide", () => {
    const from = (d: NavDirection) => {
      const slide = slideTrack(planTransition(d, opts).incoming.tracks);
      return slide ? valueAt(slide, "transform", 0) : "none";
    };
    if (opts.lowEnd) {
      for (const d of SIBLINGS) expect(from(d)).toBe("none");
      return;
    }
    expect(from("forward")).toBe("translateX(12px)");
    expect(from("back")).toBe("translateX(-12px)");
    expect(from("replace")).toBe("none");
  });

  it("every track ends at the layer's rest style", () => {
    for (const d of ALL) {
      const plan = planTransition(d, opts);
      for (const t of plan.incoming.tracks) {
        const last = t.keyframes.at(-1)!;
        if ("opacity" in last) expect(last.opacity).toBe(1);
        if ("transform" in last) expect(last.transform).toBe("none");
      }
    }
  });

  it("push brings an opaque detail over the list and settles within the push budget", () => {
    const plan = planTransition("push", opts);
    expect(plan.incoming.z).toBe(5);
    expect(plan.outgoing.z).toBe(4);
    expect(total([...plan.incoming.tracks, ...plan.outgoing.tracks])).toBeLessThanOrEqual(PUSH_SLIDE);
    expect(PUSH_SLIDE).toBeLessThan(DUR.push);
    // the detail covers the list it moves over
    expect(plan.incoming.solid).toBe(true);
    if (container) {
      // the skeleton changes nothing: the opaque page slides whole either way
      expect(planTransition("push", { ...opts, skeleton: true })).toEqual(plan);
      expect(handoffOf(plan.incoming)).toBe(0);
      // container push: opaque from the first frame, the whole page slides in from the right edge
      expect(opacityTrack(plan.incoming.tracks)).toBeUndefined();
      expect(plan.incoming.tracks[0]!.keyframes[0]!.transform).toBe("translateX(100%)");
      expect(opacityTrack(plan.outgoing.tracks)).toBeUndefined();
      expect(endOpacity(plan.outgoing), "the list under it never fades").toBeNull();
      expect(plan.outgoing.tracks[0]!.keyframes.at(-1)!.transform).toBe("translateX(-24px)");
      return;
    }
    for (const skeleton of [false, true]) {
      expectCut("push", skeleton);
      expect(planTransition("push", { ...opts, skeleton }).incoming.solid).toBe(true);
    }
    const slide = slideTrack(plan.incoming.tracks);
    if (opts.lowEnd) expect(slide).toBeUndefined();
    else expect(valueAt(slide!, "transform", 0)).toBe("translateX(24px)");
  });

  it("pop uncovers the list and settles within the push budget", () => {
    const plan = planTransition("pop", opts);
    expect(total([...plan.incoming.tracks, ...plan.outgoing.tracks])).toBeLessThanOrEqual(PUSH_SLIDE);
    if (container) {
      // the opaque detail stays on top and slides out to the right; the list under it never fades
      expect(plan.outgoing.z).toBeGreaterThan(plan.incoming.z);
      expect(plan.outgoing.solid).toBe(true);
      expect(opacityTrack(plan.incoming.tracks)).toBeUndefined();
      expect(opacityTrack(plan.outgoing.tracks)).toBeUndefined();
      expect(plan.outgoing.tracks[0]!.keyframes.at(-1)!.transform).toBe("translateX(100%)");
      expect(plan.incoming.tracks[0]!.keyframes[0]!.transform).toBe("translateX(-24px)");
      return;
    }
    expectCut("pop", false);
    expectCut("pop", true);
    const slide = slideTrack(plan.incoming.tracks);
    if (opts.lowEnd) expect(slide).toBeUndefined();
    else expect(valueAt(slide!, "transform", 0)).toBe("translateX(-8px)");
  });

  it("none animates nothing", () => {
    const plan = planTransition("none", opts);
    expect(plan.incoming.tracks).toEqual([]);
    expect(plan.outgoing.tracks).toEqual([]);
  });

  it.each(ALL)("an interrupted %s fades the new page in over the frozen ones", (direction) => {
    const plan = planTransition(direction, { ...opts, frozen: true });
    expect(plan.incoming.z).toBe(5);
    expect(plan.incoming.solid).toBe(true);
    expect(plan.outgoing.tracks).toEqual([]);
    const inc = opacityTrack(plan.incoming.tracks)!;
    expect(valueAt(inc, "opacity", handoff)).toBeCloseTo(0, 2);
    expect(valueAt(inc, "opacity", inc.duration)).toBeCloseTo(1, 2);
  });
});

describe("wide panels ignore the skeleton option", () => {
  it.each(ALL)("%s plans the same change with or without a skeleton", (direction) => {
    expect(planTransition(direction, { skeleton: true })).toEqual(planTransition(direction));
  });
});

describe("willChangeOf", () => {
  it("asks for transform only when a track moves the layer", () => {
    expect(willChangeOf(planTransition("forward", { narrow: true }).incoming)).toBe("transform, opacity");
    expect(willChangeOf(planTransition("replace", { narrow: true }).incoming)).toBe("opacity");
    expect(willChangeOf(planTransition("forward", { narrow: true }).outgoing), "the leaving page stands still").toBe("opacity");
    expect(willChangeOf(planTransition("push", { narrow: true }).outgoing)).toBe("transform, opacity");
    expect(willChangeOf({ z: 5, tracks: [] })).toBe("opacity");
  });
});

describe("low end", () => {
  it("runs at 80 % and never slides", () => {
    const fast = planTransition("forward", { lowEnd: true });
    const full = planTransition("forward");
    expect(total(fast.incoming.tracks)).toBe(Math.round(CUT_IN.ms * 0.8));
    expect(total(full.incoming.tracks)).toBe(Math.max(CUT_IN.ms, DUR.nav));
    const frozen = planTransition("forward", { lowEnd: true, frozen: true });
    expect(total(frozen.incoming.tracks)).toBe(Math.round(HANDOFF.wide * 0.8) + Math.round(THROUGH_IN.page * 0.8));
    for (const d of ALL) {
      for (const narrow of [false, true]) {
        const p = planTransition(d, { lowEnd: true, narrow });
        for (const t of [...p.incoming.tracks, ...p.outgoing.tracks]) for (const kf of t.keyframes) if ("transform" in kf) expect(kf.transform).toBe("none");
      }
    }
  });
});

describe("runRole", () => {
  const animated = (): { el: HTMLElement; calls: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] } => {
    const el = document.createElement("section");
    const calls: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = [];
    el.animate = vi.fn((frames: Keyframe[] | PropertyIndexedKeyframes | null, o?: number | KeyframeAnimationOptions) => {
      calls.push({ frames: frames as Keyframe[], opts: o as KeyframeAnimationOptions });
      return { finished: Promise.resolve() } as unknown as Animation;
    });
    return { el, calls };
  };

  it("plays every track with fill none", () => {
    const { el, calls } = animated();
    const plan = planTransition("push");
    expect(runRole(el, plan.incoming)).toHaveLength(2);
    for (const c of calls) expect(c.opts.fill).toBe("none");
  });

  it("under reduced motion only fades, capped at the reduced duration, the handoff kept in proportion", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    for (const d of ALL) {
      // the outlet passes the preference, so a phone does not slide whole pages either
      const plan = planTransition(d, { narrow: true, reduced: true });
      for (const role of [plan.incoming, plan.outgoing]) {
        const { el, calls } = animated();
        runRole(el, role);
        for (const c of calls) {
          expect(c.opts.duration).toBeLessThanOrEqual(DUR.reduced);
          for (const k of c.frames) expect("transform" in k).toBe(false);
        }
      }
    }
  });
});

/* ------------------------------------------------------------------ outlet commit timing (A6) */

class TestPage extends LitElement {
  override render() {
    return html`<p>page</p>`;
  }
}
customElements.define("af-test-page", TestPage);

const entry = (key: string) => ({
  key,
  def: { tag: "af-test-page", load: () => Promise.resolve(), titleKey: "nav.wall" },
  route: { section: "wall" as const, params: [key], path: `/${key}`, query: {} },
  basePath: "/x",
});

const layerOf = (outlet: AfRouterOutlet, key: string) => outlet.shadowRoot!.querySelector<HTMLElement>(`section[data-key="${key}"]`);

async function mounted(narrow: boolean): Promise<{ outlet: AfRouterOutlet; commits: string[] }> {
  const outlet = document.createElement("af-router-outlet") as AfRouterOutlet;
  outlet.narrow = narrow;
  document.body.append(outlet);
  await outlet.updateComplete;
  const commits: string[] = [];
  outlet.addEventListener("af-outlet-commit", (e) => commits.push((e as CustomEvent<{ key: string }>).detail.key));
  await outlet.show(entry("a"), { direction: "none" });
  return { outlet, commits };
}

describe("outlet commit timing (no hold)", () => {
  it("wide commits in the click's task; the new page waits invisible until it painted, at most the hold", async () => {
    // frames never come: a page that never painted joins when the hold runs out
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const { outlet, commits } = await mounted(false);
    void outlet.show(entry("b"), { direction: "forward" });
    // microtasks only: no timer, no frame has run yet
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(commits.at(-1), "toolbar title and navigation switch at once").toBe("b");
    expect(layerOf(outlet, "b")?.dataset.state).toBe("incoming");
    expect(layerOf(outlet, "a")?.dataset.state).toBe("outgoing");
    expect(layerOf(outlet, "b")?.style.opacity, "held at its first frame").toBe("0");
    // the stacking order is a data attribute styled in CSS, never an inline z-index (SYS 1.8)
    const top = Number(layerOf(outlet, "b")?.dataset.z);
    expect(top).toBeGreaterThan(Number(layerOf(outlet, "a")?.dataset.z));
    expect(layerOf(outlet, "b")?.style.zIndex).toBe("");
    expect(layerOf(outlet, "a")?.style.zIndex).toBe("");
    await new Promise((ok) => setTimeout(ok, 30));
    expect(layerOf(outlet, "b")?.style.opacity).toBe("0");
    await new Promise((ok) => setTimeout(ok, DUR.hold + 40));
    expect(layerOf(outlet, "b")?.style.opacity, "joined after the hold").toBe("");
    // the view was built after the commit frame, also without frames
    await new Promise((ok) => setTimeout(ok, 2 * DUR.hold + 80));
    expect(layerOf(outlet, "b")?.querySelector("af-test-page")).not.toBeNull();
  });

  it.each([
    ["wide", false, "forward", false],
    ["narrow", true, "forward", true],
    ["narrow", true, "replace", true],
    ["narrow push", true, "push", true],
  ] as const)("%s %s builds a new page after the commit, a phone shows the skeleton meanwhile; a known page is reused", async (_n, narrow, direction, skeleton) => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 4));
    const { outlet } = await mounted(narrow);
    void outlet.show(entry("b"), { direction });
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(layerOf(outlet, "b")?.querySelector("af-test-page"), "not built in the click task").toBeNull();
    expect(!!layerOf(outlet, "b")?.querySelector("af-view-skeleton"), "skeleton in the commit frame").toBe(skeleton);
    await new Promise((ok) => setTimeout(ok, 400));
    const view = layerOf(outlet, "b")?.querySelector("af-test-page");
    expect(view).not.toBeNull();
    expect(layerOf(outlet, "b")?.querySelector("af-view-skeleton"), "the skeleton left").toBeNull();
    expect((view as HTMLElement).style.opacity).toBe("");
    // the old page was dropped by nothing: going back reuses both layers
    await outlet.show(entry("a"), { direction: "back" });
    await outlet.show(entry("b"), { direction: "forward" });
    expect(layerOf(outlet, "b")?.querySelector("af-test-page")).toBe(view);
  });

  it.each(["forward", "back", "replace", "push"] as const)("narrow %s shows the new page in the commit frame, no hold; inert and phases follow after the paint", async (direction) => {
    // frames never come: the publish waits for its paint, at most the hold
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const { outlet, commits } = await mounted(true);
    const a = layerOf(outlet, "a")!;
    expect(a.inert).toBe(false);
    void outlet.show(entry("b"), { direction });
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    const b = layerOf(outlet, "b")!;
    expect(commits.at(-1)).toBe("b");
    expect(b.dataset.state).toBe("incoming");
    expect(a.dataset.state).toBe("outgoing");
    // no first frame held: the tracks run from the click (a container push slides from the edge on its own)
    expect(b.style.opacity, "not held at 0").toBe("");
    expect(b.style.transform, "not held off the edge").toBe("");
    expect(b.querySelector("af-view-skeleton"), "the skeleton in final shape").not.toBeNull();
    expect(b.dataset.solid !== undefined, "a pushed detail covers the list").toBe(direction === "push");
    // the commit frame paints before the whole page restyles for inert
    expect(a.inert, "still as it was in the commit frame").toBe(false);
    await new Promise((ok) => setTimeout(ok, DUR.hold + 40));
    expect(a.inert, "published after the paint").toBe(true);
    expect(b.inert).toBe(false);
  });

  it("narrow: the focus follows the new page once it is no longer inert", async () => {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const { outlet } = await mounted(true);
    const a = layerOf(outlet, "a")!;
    a.focus();
    void outlet.show(entry("b"), { direction: "forward" });
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    const b = layerOf(outlet, "b")!;
    expect(outlet.shadowRoot!.activeElement).not.toBe(b);
    await new Promise((ok) => setTimeout(ok, DUR.hold + 40));
    expect(outlet.shadowRoot!.activeElement).toBe(b);
  });

  it("a known layer is reported by holds, the route is handed again only when it changed", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 4));
    const { outlet } = await mounted(false);
    expect(outlet.holds("a")).toBe(true);
    expect(outlet.holds("b")).toBe(false);
    const view = layerOf(outlet, "a")!.querySelector("af-test-page") as HTMLElement & { route: unknown; basePath: string };
    const first = view.route;
    let sets = 0;
    let route = first;
    Object.defineProperty(view, "route", {
      get: () => route,
      set: (r) => {
        sets += 1;
        route = r;
      },
      configurable: true,
    });
    await outlet.show(entry("a"), { direction: "none" });
    expect(sets, "an equal route is not handed again").toBe(0);
    const moved = entry("a");
    moved.route = { ...moved.route, query: { tab: "x" } as never };
    await outlet.show(moved, { direction: "none" });
    expect(sets, "a changed query is").toBe(1);
    const other = entry("a");
    other.route = { ...other.route, path: "/a/2" };
    await outlet.show(other, { direction: "none" });
    expect(sets, "a changed path is").toBe(2);
  });

  it("going back before the new page showed drops it at once and plays the old page's fade back", async () => {
    vi.stubGlobal("requestAnimationFrame", () => 0);
    const { outlet, commits } = await mounted(false);
    void outlet.show(entry("b"), { direction: "forward" });
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    void outlet.show(entry("a"), { direction: "back" });
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    expect(commits.at(-1)).toBe("a");
    expect(layerOf(outlet, "b")?.dataset.state, "never shown at full strength").toBe("hidden");
    await new Promise((ok) => setTimeout(ok, DUR.hold + 40));
    expect(layerOf(outlet, "b")?.dataset.state).toBe("hidden");
    expect(layerOf(outlet, "a")?.dataset.state).toBe("active");
  });
});

describe("outlet stacking order in CSS", () => {
  it("every transition level is a rule on the local z tokens", () => {
    const css = [AfRouterOutletClass.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText: string }).cssText)
      .join("\n");
    for (const z of [2, 3, 4, 5]) expect(css).toMatch(new RegExp(`\\.layer\\[data-z="${z}"\\]\\s*\\{\\s*z-index:\\s*var\\(--af-z-local-${z}\\)`));
  });
});

describe("outlet warm neighbours", () => {
  it("keeps a wanted neighbour painted at opacity 0, a page at rest without that skips its rendering", () => {
    const css = [AfRouterOutletClass.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText: string }).cssText)
      .join("\n");
    expect(css).toMatch(/\.layer\[data-state="hidden"\]:not\(\[data-warm\]\)\s*\{[^}]*content-visibility:\s*hidden/);
    const warm = css.match(/\.layer\[data-state="hidden"\]\[data-warm\]\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(warm).toMatch(/opacity:\s*0/);
    expect(warm).not.toMatch(/visibility|content-visibility|pointer-events/);
    // an outgoing page changes no inherited property (that would restyle the whole page in the commit frame)
    expect(css).not.toMatch(/\.layer\[data-state="outgoing"\]/);
  });

  it("marks pre-rendered layers warm and unmarks them once they are no longer wanted", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 4));
    vi.stubGlobal("navigator", { ...navigator, hardwareConcurrency: 8, deviceMemory: 8 });
    const { outlet } = await mounted(false);
    await outlet.prerender([entry("b"), entry("c")]);
    expect(outlet.holds("b")).toBe(true);
    expect(layerOf(outlet, "b")!.hasAttribute("data-warm")).toBe(true);
    expect(layerOf(outlet, "c")!.hasAttribute("data-warm")).toBe(true);
    await outlet.prerender([entry("c")]);
    expect(layerOf(outlet, "b")!.hasAttribute("data-warm"), "b is no longer a neighbour").toBe(false);
    expect(layerOf(outlet, "c")!.hasAttribute("data-warm")).toBe(true);
  });
});

describe("outlet makeRoom (docked side sheet)", () => {
  type Box = { left: number; top: number; width: number };
  /**
   * The active test page gets `html` as its tree; each element with a data-box ("l,t,w" before and
   * "l,t,w" after the change, split by "|") reports that box, the second once the change ran.
   */
  const setup = async (markup: string) => {
    const { outlet } = await mounted(false);
    const view = layerOf(outlet, "a")!.querySelector(".column > *")!;
    await (view as LitElement).updateComplete;
    view.shadowRoot!.innerHTML = markup;
    let after = false;
    const calls: { el: string; frames: Keyframe[] }[] = [];
    for (const el of view.shadowRoot!.querySelectorAll<HTMLElement>("*")) {
      const spec = el.dataset.box;
      const parse = (x: string): Box => {
        const [left, top, width] = x.split(",").map(Number);
        return { left: left!, top: top!, width: width! };
      };
      const [b0, b1] = spec
        ? spec.split("|").map(parse)
        : [
            { left: 0, top: 0, width: 0 },
            { left: 0, top: 0, width: 0 },
          ];
      el.getBoundingClientRect = () => ({ ...(after ? (b1 ?? b0) : b0)!, height: 10 }) as DOMRect;
      el.animate = vi.fn((frames: Keyframe[]) => {
        calls.push({ el: el.className, frames });
        return { finished: Promise.resolve(), cancel() {} } as unknown as Animation;
      }) as never;
    }
    const change = vi.fn(() => {
      after = true;
    });
    return { outlet, view, calls, change };
  };
  const slide = (x: number, y = 0) => [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }];

  it("every block glides from where it stood to its new place after the change ran once (FLIP), the page never fades", async () => {
    const { outlet, calls, change } = await setup(
      `<style></style><div class="wrap" data-box="0,0,1200|0,0,800"><div class="stage" data-box="0,0,700|0,0,460"></div><div class="side" data-box="700,0,500|460,0,340"></div></div>`,
    );
    outlet.makeRoom(change);
    expect(change).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([{ el: "side", frames: slide(240) }]);
    for (const c of calls) for (const k of c.frames) expect("opacity" in k).toBe(false);
  });

  it("a block inside a moving block plays only its own move, against its parent's", async () => {
    const { outlet, calls, change } = await setup(
      `<div class="a" data-box="0,0,600|0,0,600"></div><div class="side" data-box="700,0,500|460,0,340"><div class="with" data-box="700,40,500|460,40,340"></div><div class="more" data-box="700,200,500|460,120,340"><span class="pic" data-box="900,200,100|700,120,100"></span></div></div>`,
    );
    outlet.makeRoom(change);
    expect(calls).toEqual([
      { el: "side", frames: slide(240) },
      { el: "more", frames: slide(0, 80) },
      { el: "pic", frames: slide(-40) },
    ]);
  });

  it("never starts a view transition (its cross-fade drew the whole page twice)", async () => {
    const start = vi.fn();
    (document as unknown as { startViewTransition: unknown }).startViewTransition = start;
    try {
      const { outlet, change } = await setup(`<div class="a" data-box="0,0,600|0,0,500"></div><div class="b" data-box="600,0,600|500,0,300"></div>`);
      outlet.makeRoom(change);
      expect(start).not.toHaveBeenCalled();
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
    }
  });

  it("takes the view's own blocks when it names them (MakeRoomBlocks)", async () => {
    const { outlet, view, calls, change } = await setup(
      `<div class="a" data-box="0,0,600|0,0,600"><i class="deep" data-box="300,0,10|100,0,10"></i></div><div class="b" data-box="600,0,600|500,0,300"></div>`,
    );
    (view as unknown as { layoutBlocks: () => unknown }).layoutBlocks = () => [{ el: view.shadowRoot!.querySelector(".deep"), kids: [] }];
    outlet.makeRoom(change);
    expect(calls).toEqual([{ el: "deep", frames: slide(200) }]);
  });

  it("nothing moved, reduced motion or no page: only the change", async () => {
    const still = await setup(`<div class="a" data-box="0,0,600|0,0,600"></div><div class="b" data-box="600,0,600|600,0,600"></div>`);
    still.outlet.makeRoom(still.change);
    expect(still.change).toHaveBeenCalledTimes(1);
    expect(still.calls).toEqual([]);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    const reduced = await setup(`<div class="a" data-box="0,0,600|0,0,600"></div><div class="b" data-box="600,0,600|300,0,600"></div>`);
    reduced.outlet.makeRoom(reduced.change);
    expect(reduced.change).toHaveBeenCalledTimes(1);
    expect(reduced.calls).toEqual([]);
    const empty = document.createElement("af-router-outlet") as AfRouterOutlet;
    const none = vi.fn();
    empty.makeRoom(none);
    expect(none).toHaveBeenCalledTimes(1);
  });
});

describe("outlet blockTree", () => {
  const box = (el: Element, width: number) => {
    el.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: width ? 10 : 0 }) as DOMRect;
  };
  it("descends single wrappers, skips style, slot and boxes without size, and stops three levels deep", () => {
    const host = document.createElement("div");
    host.attachShadow({ mode: "open" }).innerHTML =
      `<style></style><slot></slot><div class="wrap"><section class="a"><p class="b"><span class="c"><em class="d"></em></span></p></section><section class="z"></section><section class="gone"></section></div>`;
    for (const el of host.shadowRoot!.querySelectorAll("*")) box(el, el.className === "gone" ? 0 : 100);
    const names = (nodes: { el: Element; kids: unknown[] }[]): unknown => nodes.map((n) => [n.el.className, names(n.kids as never)]);
    expect(names(blockTree(host))).toEqual([
      ["a", [["b", [["c", []]]]]],
      ["z", []],
    ]);
  });
});

describe("outlet page ground", () => {
  it("paints the ground on the outlet; layers are transparent unless solid", () => {
    const css = [AfRouterOutletClass.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText: string }).cssText)
      .join("\n");
    expect(css).toMatch(/:host\s*\{[^}]*background:\s*var\(--af-surface-ground\)/);
    const layer = css.match(/\.layer\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(layer).not.toMatch(/background/);
    expect(css).toMatch(/\.layer\[data-solid\]\s*\{[^}]*background:\s*var\(--af-surface-ground\)/);
  });

  it("includes the base styles, so a page's column and its children are border-box", () => {
    const sheets = [AfRouterOutletClass.styles].flat(Infinity);
    expect(sheets).toContain(baseStyles);
  });
});

describe("handoff helpers", () => {
  it("finds where the EASE.std fade is down to a level", () => {
    expect(fadeOutFraction(1)).toBeCloseTo(0, 6);
    expect(fadeOutFraction(0.1)).toBeGreaterThan(0.4);
    expect(fadeOutFraction(0.1)).toBeLessThan(0.5);
    expect(HANDOFF_LEVEL, "the motion gate's ghost limit").toBe(0.05);
    expect(HANDOFF.wide).toBe(Math.ceil(THROUGH_OUT.wide * fadeOutFraction(0.05)));
    expect(fadeOutFraction(0)).toBeCloseTo(1, 3);
    expect(EASE.std).toBe("cubic-bezier(.25, 1, .5, 1)");
  });

  it("holds a role at its first frame, reduced motion only the opacity; hidden holds it invisible in place", () => {
    const fade = planTransition("forward").incoming;
    expect(holdStyle(fade, false)).toEqual({ opacity: "0.6", transform: "translateX(12px)" });
    expect(holdStyle(fade, true)).toEqual({ opacity: "0.6" });
    expect(holdStyle(fade, false, true)).toEqual({ opacity: "0", transform: "translateX(12px)" });
    expect(holdStyle(fade, true, true)).toEqual({ opacity: "0" });
    expect(holdStyle(planTransition("forward", { frozen: true }).incoming, false)).toEqual({ opacity: "0", transform: "translateX(12px)" });
    expect(holdStyle(planTransition("push", { narrow: true }).incoming, false)).toEqual({ transform: "translateX(100%)" });
  });

  it("a late page skips at most its handoff, so its visible ramp always runs whole", () => {
    const el = document.createElement("section");
    const anims: { currentTime: number | null }[] = [];
    el.animate = vi.fn(() => {
      const a = { currentTime: 0 as number | null, finished: Promise.resolve() };
      anims.push(a);
      return a as unknown as Animation;
    });
    const role = planTransition("forward", { frozen: true }).incoming;
    runRole(el, role, 500, handoffOf(role));
    for (const a of anims) expect(a.currentTime).toBe(HANDOFF.wide);
    anims.length = 0;
    runRole(el, role, 5, handoffOf(role));
    for (const a of anims) expect(a.currentTime).toBe(5);
  });
});

describe("outlet durations are DUR steps", () => {
  it("the slide, the cut and the old page's fade run on the shared scale", () => {
    expect(PUSH_SLIDE).toBe(DUR.nav);
    expect(THROUGH_IN.page).toBe(DUR.fast);
    expect(CUT_IN.ms).toBe(DUR.tab);
    expect(THROUGH_OUT).toEqual({ wide: DUR.press, narrow: DUR.dwell });
  });
});
