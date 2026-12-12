/* ------------------------------------------------------------------ in-page probe */
export const PROBE = () => {
  const deepAll = (root, sel, acc = []) => {
    for (const el of root.querySelectorAll(sel)) acc.push(el);
    for (const el of root.querySelectorAll("*")) if (el.shadowRoot) deepAll(el.shadowRoot, sel, acc);
    return acc;
  };
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  /** The outlet layer an element lives in, or null for the shell chrome. */
  const layerOf = (el) => {
    for (let n = el; n; n = up(n)) if (n instanceof Element && n.localName === "section" && n.classList.contains("layer")) return n;
    return null;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (r.bottom < 0 || r.top > innerHeight) return false;
    const layer = layerOf(el);
    return !layer || layer.dataset.state === "active" || layer.dataset.state === "incoming";
  };
  window.__shifts = [];
  window.__long = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        window.__shifts.push({
          t: e.startTime,
          value: e.value,
          recent: e.hadRecentInput,
          sources: (e.sources ?? []).map((s) => {
            const n = s.node;
            const name = n ? (n.nodeType === 1 ? `${n.localName}${n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\s+/).join(".") : ""}` : n.nodeName) : "?";
            // where it sits names a source the API cannot hand over (nodes in shadow trees come back null)
            const r = s.currentRect;
            return {
              node: name,
              dy: Math.round(r.y - s.previousRect.y),
              dx: Math.round(r.x - s.previousRect.x),
              at: `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`,
            };
          }),
        });
      }
    }).observe({ type: "layout-shift", buffered: true });
  } catch {
    // the entry type is not supported in this browser: the capture runs without it
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__long.push({ t: e.startTime, d: e.duration });
    }).observe({ type: "longtask", buffered: true });
  } catch {
    // the entry type is not supported in this browser: the capture runs without it
  }

  const sr = () => document.querySelector("artframe-studio-panel")?.shadowRoot;
  const layers = () => [...(sr()?.querySelector("af-router-outlet")?.shadowRoot?.querySelectorAll("section.layer") ?? [])];
  const rectOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left * 10) / 10, w: Math.round(r.width * 10) / 10 };
  };
  /** Rule geometry, opacity and how far its end is from the current item (0 = flush). */
  const rule = (host, ruleSel, curSel) => {
    const rl = host?.shadowRoot?.querySelector(ruleSel);
    if (!rl) return undefined;
    const r = rectOf(rl);
    const cur = curSel ? host.shadowRoot.querySelector(curSel) : null;
    const c = rectOf(cur);
    return {
      ...r,
      op: Number(getComputedStyle(rl).opacity),
      dx: c ? Math.round((r.x - c.x) * 10) / 10 : null,
      dw: c ? Math.round((r.w - c.w) * 10) / 10 : null,
      cx: c ? Math.round((r.x + r.w / 2 - (c.x + c.w / 2)) * 10) / 10 : null,
    };
  };
  const indicator = () => {
    const out = {};
    const nav = sr()?.querySelector("af-toolbar")?.shadowRoot?.querySelector("af-segmented-nav");
    const n = rule(nav, ".rule", 'a[aria-current="page"] .label');
    if (n) out.navRule = n;
    const wallTabs = deepAll(sr() ?? document, "af-wall-tabs").filter(visible)[0];
    const w = rule(wallTabs, ".rule", '[aria-selected="true"]');
    if (w) out.wallRule = w;
    const seg = deepAll(sr() ?? document, "af-segmented").filter(visible)[0];
    const s = rule(seg, ".thumb", '[aria-checked="true"], [aria-selected="true"], [aria-pressed="true"]');
    if (s) out.segThumb = s;
    const bn = sr()?.querySelector("af-bottom-nav");
    const b = rule(bn, ".rule", 'a[aria-current="page"]');
    if (b) out.bottomRule = b;
    return out;
  };
  /** The topmost open sheet or dialog: its panel's place and opacity, and whether its scrim spans the whole panel box. */
  const sheetInfo = () => {
    // af-dialog (af-confirm's dialog) is an af-sheet under its own tag
    const open = deepAll(sr() ?? document, "af-sheet, af-dialog").filter((el) => el.open || el.shadowRoot?.querySelector(".layer")?.matches(":popover-open"));
    const el = open.at(-1);
    const panel = el?.shadowRoot?.querySelector(".panel");
    if (!panel) return null;
    const r = panel.getBoundingClientRect();
    const scrim = el.shadowRoot.querySelector(".scrim");
    const host = document.querySelector("artframe-studio-panel").getBoundingClientRect();
    const sc = scrim?.getBoundingClientRect();
    const cover = !!sc && sc.left <= host.left + 1 && sc.top <= host.top + 1 && sc.right >= host.right - 1 && sc.bottom >= host.bottom - 1;
    return {
      op: Math.round(Number(getComputedStyle(panel).opacity) * 100) / 100,
      x: Math.round(r.left),
      y: Math.round(r.top),
      visible: r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth,
      modal: !!scrim,
      scrimOp: scrim ? Math.round(Number(getComputedStyle(scrim).opacity) * 100) / 100 : null,
      scrimCover: cover,
    };
  };
  const sample = () => {
    const ls = layers();
    const by = (st) => ls.find((l) => l.dataset.state === st);
    const cur = by("incoming") ?? by("active");
    const out = by("outgoing");
    const view = cur?.querySelector(".column")?.firstElementChild;
    const header = view?.shadowRoot ? deepAll(view.shadowRoot, "af-page-header")[0] : null;
    const scroll = {};
    const restore = {};
    for (const l of ls) {
      if (l.dataset.state === "hidden" || l.dataset.state === "preparing") continue;
      scroll[l.dataset.key] = Math.round(l.scrollTop);
      if (l.dataset.restoreTop) restore[l.dataset.key] = l.dataset.restoreTop;
    }
    return {
      key: cur?.dataset.key ?? null,
      state: cur?.dataset.state ?? null,
      viewTag: view?.localName ?? null,
      inOp: cur ? Math.round(Number(getComputedStyle(cur).opacity) * 100) / 100 : null,
      inZ: cur ? Number(cur.style.zIndex || 0) : null,
      // left edge of the layers against the outlet: a container push or pop moves a whole opaque page
      inX: cur ? Math.round(cur.getBoundingClientRect().left - (cur.parentElement?.getBoundingClientRect().left ?? 0)) : null,
      outX: out ? Math.round(out.getBoundingClientRect().left - (out.parentElement?.getBoundingClientRect().left ?? 0)) : null,
      w: cur ? Math.round(cur.getBoundingClientRect().width) : null,
      outKey: out?.dataset.key ?? null,
      outOp: out ? Math.round(Number(getComputedStyle(out).opacity) * 100) / 100 : null,
      outZ: out ? Number(out.style.zIndex || 0) : null,
      layers: ls.map((l) => `${l.dataset.key}:${l.dataset.state}`).join(","),
      scroll,
      restore,
      sheet: sheetInfo(),
      // toolbar titles drawn at once (narrow): more than one is a double exposure
      titles: [...(sr()?.querySelector("af-toolbar")?.shadowRoot?.querySelectorAll(".page-title > span") ?? [])]
        .filter((e) => Number(getComputedStyle(e).opacity) > 0.05)
        .map((e) => e.textContent.trim()),
      // leaving layers that fade to 0 on the compositor but rest visible: they show again when the fade ends before the outlet hides them
      exposed: ls
        .filter((l) => l.dataset.state === "outgoing" && l.style.opacity !== "0")
        .filter((l) => l.getAnimations().some((a) => a.playState === "running" && Number(a.effect?.getKeyframes?.().at(-1)?.opacity ?? 1) === 0))
        .map((l) => l.dataset.key),
      skeletons: deepAll(sr() ?? document, "af-skeleton, af-view-skeleton")
        .filter(visible)
        .filter((e) => Number(getComputedStyle(e).opacity) > 0.05).length,
      heading: header?.getAttribute("heading") ?? null,
      title: sr()?.querySelector("af-toolbar")?.pageTitle ?? null,
      ind: indicator(),
    };
  };
  window.__probe = {
    start() {
      window.__samples = [];
      window.__counting = true;
      window.__t0 = performance.now();
      window.__wall0 = Date.now();
      window.__shiftsFrom = window.__shifts.length;
      window.__longFrom = window.__long.length;
      window.__samples.push({ t: 0, pre: true, ...sample() });
      // a tap in the commit frame (the first frame after the click) must not reach the page that leaves
      const outlet = sr()?.querySelector("af-router-outlet");
      const was = layers().find((l) => l.dataset.state === "active");
      const box = was?.getBoundingClientRect();
      window.__tap = null;
      let tapPending = !!(outlet && was && box);
      const loop = () => {
        if (!window.__counting) return;
        if (tapPending) {
          tapPending = false;
          const x = box.left + box.width / 2;
          const y = box.top + Math.min(box.height / 2, 300);
          const hit = outlet.shadowRoot.elementFromPoint(x, y);
          const layer = hit?.closest?.("section.layer");
          window.__tap = { t: Math.round(performance.now() - window.__t0), left: was.dataset.state, hit: layer ? layer.dataset.key : hit?.className || hit?.localName || null, old: was.dataset.key };
        }
        const s0 = performance.now();
        const s = sample();
        window.__samples.push({ t: Math.round(s0 - window.__t0), cost: Math.round((performance.now() - s0) * 10) / 10, ...s });
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },
    stop() {
      window.__counting = false;
      return {
        samples: window.__samples,
        shifts: window.__shifts.slice(window.__shiftsFrom).map((s) => ({ ...s, t: Math.round(s.t - window.__t0) })),
        long: window.__long.slice(window.__longFrom).map((l) => ({ t: Math.round(l.t - window.__t0), d: Math.round(l.d) })),
        tap: window.__tap,
      };
    },
    activeLayer: () => layers().find((l) => l.dataset.state === "active"),
    deepAll,
    visible,
  };
};
