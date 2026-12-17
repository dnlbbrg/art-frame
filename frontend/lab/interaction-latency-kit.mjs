/**
 * The measuring kit of lab/interaction-latency.mjs: the recorder that runs in every page (Event Timing, long tasks, frame
 * gaps), what "a route is on screen" means for each route, and `pageOf`, which gives a journey `measure()` and the results.
 */

import { join } from "node:path";

/** Runs in the page before the panel starts: records every event over 16 ms, every long task, and (on demand) the gaps between frames. */
export const INIT = () => {
  const lat = { events: [], long: [], gaps: [], watching: false, watch: null };
  window.__lat = lat;
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) lat.events.push({ name: e.name, start: e.startTime, duration: e.duration, id: e.interactionId });
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) lat.long.push({ start: e.startTime, duration: e.duration });
  }).observe({ type: "longtask", buffered: true });
  // the gaps between painted frames while watched: a drag is answered once per frame, so a long gap is a long answer
  lat.watch = (on) => {
    lat.watching = on;
    if (!on) return;
    let last = 0;
    const tick = (now) => {
      if (!lat.watching) return;
      if (last) lat.gaps.push({ start: last, duration: now - last });
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /** Every element matching `selector`, through all shadow roots. */
  window.__deep = (selector, root = document, found = []) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.matches(selector)) found.push(el);
      if (el.shadowRoot) window.__deep(selector, el.shadowRoot, found);
    }
    return found;
  };
};

/** Runs in the page: the time the route's own content was first on screen, or false. */
export const ROUTE_READY = (route) => {
  const found = (selector, n = 1) => window.__deep?.(selector).length >= n;
  const ready = {
    // a phone holds its pictures in a sheet, so only the frames count there
    wall: () => found(".slot") && (innerWidth < 600 || found("af-thumb.tile", 3)),
    frames: () => found("af-frame-unit", 12),
    library: () => found("af-thumb.tile", 6),
    schedules: () => found(".row[data-id]"),
    activity: () => found("af-activity-row"),
  };
  return ready[route]() ? performance.now() : false;
};

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** The page helpers of one journey. `ctx.readyAt` is when the first route was on screen (ms since navigation). */
export function pageOf(page, ctx = {}) {
  const windows = [];
  const results = {};
  const wrong = [];
  const self = {
    page,
    ...ctx,
    /** Waits until `ready()` holds in the page; resolves with how long after the call it did. */
    async until(predicate, arg) {
      const from = await page.evaluate(() => performance.now());
      const at = await page.waitForFunction(predicate, arg, { polling: "raf", timeout: 30_000 }).then((h) => h.jsonValue());
      return Math.round(at - from);
    },
    /**
     * Does `act`, waits for the page to settle and records what the input cost: `ms` is the longest Event Timing
     * duration (input to next paint) of the events it caused, `longTasks` the durations of the tasks over 50 ms that
     * ran since, `inp` the same for the events that make an interaction (press, release, click, key; not the hover events
     * around them), `gap` the longest wait between two frames when `watch` is set.
     */
    async measure(name, act, { watch = false, settle = 900 } = {}) {
      const start = await page.evaluate((w) => (window.__lat.watch(w), performance.now()), watch);
      await act();
      await page.waitForTimeout(settle);
      const end = await page.evaluate(() => (window.__lat.watch(false), performance.now()));
      const read = await page.evaluate(
        ([from, to]) => ({
          events: window.__lat.events.filter((e) => e.start >= from - 1 && e.start <= to).map((e) => ({ name: e.name, ms: e.duration, id: e.id })),
          long: window.__lat.long.filter((t) => t.start >= from - 1 && t.start <= to).map((t) => t.duration),
          gaps: window.__lat.gaps.filter((g) => g.start >= from && g.start <= to).map((g) => g.duration),
        }),
        [start, end],
      );
      windows.push({ name, start, end });
      const slowest = read.events.reduce((a, e) => (e.ms > a.ms ? e : a), { name: "", ms: 0 });
      const gap = Math.round(Math.max(0, ...read.gaps));
      const inp = Math.max(0, ...read.events.filter((e) => e.id).map((e) => e.ms));
      results[name] = {
        ms: Math.max(slowest.ms, gap),
        inp,
        event: slowest.name,
        gap,
        longTasks: read.long.map(Math.round),
      };
      return results[name];
    },
    /** A screenshot of the state a journey reached (not measured), named after the journey step and the viewport. */
    shot: (label) => page.screenshot({ path: join(ctx.out, `${label}-${ctx.viewport.name}.png`), timeout: 60_000 }),
    /** A journey that did not do what it claims measures nothing: a wrong answer here fails the lab. */
    async expect(what, wanted, read) {
      const got = await read();
      if (JSON.stringify(got) !== JSON.stringify(wanted)) wrong.push(`${what}: wanted ${JSON.stringify(wanted)}, got ${JSON.stringify(got)}`);
    },
    wrong: () => wrong,
    /** Records a number the journey could not take from a window (a journey that stopped). */
    record(name, value) {
      results[name] = value;
    },
    results: () => results,
    /** Every long task since `readyAt`, labelled with the interaction it ran in (or "<label> idle"). */
    async longTasksAfter(readyAt, label) {
      const long = await page.evaluate(() => window.__lat.long);
      return long.filter((t) => t.start > readyAt).map((t) => ({ where: windows.find((w) => t.start >= w.start - 1 && t.start <= w.end)?.name ?? `${label} idle`, duration: t.duration }));
    },
    idleLongTasks: (route, readyAt) => self.longTasksAfter(readyAt, route),
    longTasksAfterFirstRender: () => self.longTasksAfter(ctx.readyAt ?? 0, ctx.journey ?? "journey"),
  };
  return self;
}
