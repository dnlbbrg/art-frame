/** Helpers injected into the page under test as window.__a11y (they run in the browser, not in node). */
/** In the page: helpers kept on window.__a11y, so a check calls them by name. */
export const HELPERS = () => {
  const deepActive = () => {
    let a = document.activeElement;
    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
    return a;
  };
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  const within = (el, host) => {
    for (let n = el; n; n = up(n)) if (n === host) return true;
    return false;
  };
  const path = (el) => {
    const parts = [];
    for (let n = el; n && parts.length < 4; n = n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode) {
      if (!(n instanceof Element)) break;
      const hint = n.getAttribute("aria-label") || n.getAttribute("label") || n.getAttribute("data-id") || (n.textContent || "").trim().slice(0, 24);
      const cls = n.className && typeof n.className === "string" ? `.${n.className.split(" ")[0]}` : "";
      parts.unshift(n.localName + cls + (parts.length === 0 && hint ? ` "${hint.replace(/\s+/g, " ")}"` : ""));
    }
    return parts.join(" > ");
  };
  const topAt = (x, y) => {
    let e = document.elementFromPoint(x, y);
    for (let d = e?.shadowRoot?.elementFromPoint(x, y); d && d !== e; d = e.shadowRoot?.elementFromPoint(x, y)) e = d;
    return e;
  };
  /** Which open sheet or dialog an element sits in, or null. */
  const sheetOf = (el) => {
    for (let n = el; n; n = up(n)) if ((n.localName === "af-sheet" || n.localName === "af-dialog") && n.open) return n;
    return null;
  };
  const openSheets = () => {
    const out = [];
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if ((el.localName === "af-sheet" || el.localName === "af-dialog") && el.open) out.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    walk(document);
    return out;
  };
  const stop = (visit) => {
    const a = deepActive();
    if (!a || a === document.body || a === document.documentElement) return { body: true };
    const again = a.__a11yVisit !== undefined;
    a.__a11yVisit ??= visit;
    const r = a.getBoundingClientRect();
    const inView = r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    // Focus Not Obscured (2.4.11): some point of the control, inset a little, shows the control itself
    const points = [
      [0.5, 0.5],
      [0.2, 0.5],
      [0.8, 0.5],
      [0.5, 0.2],
      [0.5, 0.8],
    ].map(([fx, fy]) => [r.left + r.width * fx, r.top + r.height * fy]);
    const clear =
      inView &&
      points.some(([x, y]) => {
        const top = topAt(x, y);
        return !!top && (within(top, a) || within(a, top));
      });
    return { again, visit: a.__a11yVisit, inView, clear, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, path: path(a), tag: a.localName, inSheet: !!sheetOf(a) };
  };
  /** Elements a pointer can click (cursor: pointer) that no key can reach: the top of each pointer region without a focusable inside or around it. */
  const pointerOnly = () => {
    const all = [];
    const deep = (root) => {
      for (const el of root.querySelectorAll("*")) {
        all.push(el);
        if (el.shadowRoot) deep(el.shadowRoot);
      }
    };
    deep(document);
    const FOCUS =
      'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"], [role="button"], [role="link"], [role="tab"], [role="radio"], [role="checkbox"], [role="menuitem"], [role="option"], [role="switch"]';
    const resting = [
      ...(document.querySelector("artframe-studio-panel")?.shadowRoot?.querySelector("af-router-outlet")?.shadowRoot?.querySelectorAll('section.layer:not([data-state="active"])') ?? []),
    ];
    const shown = (el) => {
      for (let n = el; n; n = up(n)) {
        if (!(n instanceof Element)) continue;
        if (resting.includes(n) || n.hasAttribute("inert") || n.getAttribute("aria-hidden") === "true") return false;
        const cs = getComputedStyle(n);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 3 && r.height > 3 && r.bottom > 0 && r.top < innerHeight;
    };
    const pointer = (el) => getComputedStyle(el).cursor === "pointer";
    const focusableIn = (el) => {
      if (el.matches(FOCUS)) return true;
      if (el.shadowRoot && [...el.shadowRoot.querySelectorAll(FOCUS)].length) return true;
      return !!el.querySelector(FOCUS);
    };
    const out = [];
    for (const el of all) {
      if (!pointer(el) || !shown(el)) continue;
      const parent = up(el);
      if (parent instanceof Element && pointer(parent)) continue;
      let ok = focusableIn(el);
      for (let n = el; n && !ok; n = up(n)) if (n instanceof Element && n.matches(FOCUS)) ok = true;
      if (el.matches("label") || el.closest?.("label")) ok = true;
      if (!ok) out.push(path(el));
    }
    return out;
  };
  /** Resolves when the focused control has stopped moving (a smooth scroll to bring it into view takes a while). */
  const settle = () =>
    new Promise((done) => {
      let last = "";
      let same = 0;
      const t0 = performance.now();
      const tick = () => {
        const a = deepActive();
        const r = a ? a.getBoundingClientRect() : null;
        const now = r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : "";
        same = now === last ? same + 1 : 0;
        last = now;
        if (same >= 4 || performance.now() - t0 > 1500) done();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  window.__a11y = { settle, deepActive, path, within, sheetOf, openSheets, stop, pointerOnly, topAt };
};
