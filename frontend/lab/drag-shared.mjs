import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The ghost's grab point may sit this far from the pointer (px). */
export const MAX_PX = 3;
/** A ghost in a frame's picture area is at most this far from the pointer (half the lifted long side, 160 px). */
export const REACH = 80;
/** A picture hovering over a frame stands this far out of the picture area (`--af-drag-hover-out`). */
export const HOVER_OUT = 8;
export const SETTLE = 450;

export const DEEP = () => {
  window.__deep = (sel, root = document, acc = []) => {
    for (const el of root.querySelectorAll(sel)) acc.push(el);
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) window.__deep(sel, el.shadowRoot, acc);
    return acc;
  };
  window.__rect = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  };
  /** Elements matching `sel` inside the shadow root of the first `host` (deep), on screen. */
  window.__visibleIn = (host, sel) =>
    window.__visibleOf(
      window
        .__deep(host)
        .filter((h) => h.getBoundingClientRect().width > 0)
        .flatMap((h) => [...(h.shadowRoot?.querySelectorAll(sel) ?? [])]),
    );
  window.__visible = (sel) => window.__visibleOf(window.__deep(sel));
  window.__visibleOf = (els) =>
    els
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 4 && r.height > 4 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth)
      .map(({ r }) => ({ left: r.left, top: r.top, width: r.width, height: r.height }));
};

export const log = { shots: [], series: [], notes: [], failures: [] };

/** The ghost's box and how far the pressed point of the picture sits from the pointer. */
export async function measure(page, pointer, grab) {
  return page.evaluate(
    ({ pointer, grab, hoverOut }) => {
      const ghost = window.__deep("af-drag-ghost")[0];
      const box = ghost?.shadowRoot?.querySelector(".box");
      if (!box) return { ghost: false };
      const r = box.getBoundingClientRect();
      const at = { x: r.left + grab.u * r.width, y: r.top + grab.v * r.height };
      const gap = Math.hypot(Math.max(r.left - pointer.x, 0, pointer.x - r.right), Math.max(r.top - pointer.y, 0, pointer.y - r.bottom));
      const distance = Math.hypot(at.x - pointer.x, at.y - pointer.y);
      const slot = window.__deep('.slot.drop, af-frame-unit[drop], .card[data-drop="over"]')[0]?.getBoundingClientRect();
      // hovering, the picture stands out of the picture area by the hover space; it never leaves the frame further
      const out = hoverOut + 1;
      const inSlot = slot ? r.left >= slot.left - out && r.right <= slot.right + out && r.top >= slot.top - out && r.bottom <= slot.bottom + out : null;
      return {
        ghost: true,
        phase: ghost.dataset.phase,
        snapped: ghost.dataset.phase === "over" && !!slot && distance > 3,
        pointerGap: Math.round(gap * 10) / 10,
        inSlot,
        reason: ghost.reason,
        box: { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        distance: Math.round(Math.hypot(at.x - pointer.x, at.y - pointer.y) * 10) / 10,
        topLayer: ghost.matches(":popover-open"),
      };
    },
    { pointer, grab, hoverOut: HOVER_OUT },
  );
}

export async function shot(page, dir, name, pointer, grab, check = true) {
  const file = join(dir, `${name}.png`);
  await page.screenshot({ path: file });
  const m = pointer ? await measure(page, pointer, grab) : null;
  log.shots.push({ file, pointer, ...m });
  if (check && m?.snapped) {
    if (m.pointerGap > REACH || !m.inSlot) log.failures.push(`${file}: near a frame the ghost must sit in its picture area by the pointer (gap ${m.pointerGap}, in slot ${m.inSlot})`);
  } else if (check && m?.ghost && m.distance > MAX_PX && !["land", "back"].includes(m.phase)) log.failures.push(`${file}: ghost ${m.distance}px from the pointer`);
  return m;
}

/** Record painted frames while `act` runs (CDP screencast), written as a numbered PNG series. */
export async function series(page, dir, name, act, ms = 1000) {
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  const onFrame = (ev) => {
    frames.push({ t: Date.now(), data: ev.data });
    cdp.send("Page.screencastFrameAck", { sessionId: ev.sessionId }).catch(() => {});
  };
  cdp.on("Page.screencastFrame", onFrame);
  const vp = page.viewportSize();
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: vp.width, maxHeight: vp.height, everyNthFrame: 1 });
  await page.waitForTimeout(60);
  const t0 = Date.now();
  await act();
  await page.waitForTimeout(ms);
  await cdp.send("Page.stopScreencast");
  cdp.off("Page.screencastFrame", onFrame);
  await cdp.detach();
  const sub = join(dir, name);
  mkdirSync(sub, { recursive: true });
  const kept = frames.filter((f) => f.t >= t0 - 40);
  kept.forEach((f, i) => writeFileSync(join(sub, `${String(i).padStart(2, "0")}-${f.t - t0}ms.png`), Buffer.from(f.data, "base64")));
  log.series.push({ dir: sub, frames: kept.length });
  return kept.length;
}

export async function glide(page, from, to, steps = 14) {
  for (let i = 1; i <= steps; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
}
