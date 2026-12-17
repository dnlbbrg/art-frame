/**
 * The edges gate, in-page part one (lab/gates/edges.mjs): the app bar's edges, the active page and the ink of every
 * element (its words, pictures, icons, borders and fills). Source text, joined into `inPage` by edges-rows.mjs.
 */
export const INK = `
  const panel = document.querySelector("artframe-studio-panel");
  const shell = panel && panel.shadowRoot;
  if (!shell) return null;
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  const deep = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) deep(el.shadowRoot, acc);
    }
    return acc;
  };
  const shown = (el) => {
    let alpha = 1;
    for (let n = el; n; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || n.hasAttribute("inert")) return false;
      // screen reader text (.sr-only): a one pixel box that clips its text
      if (cs.overflowX !== "visible" && n.getBoundingClientRect().width <= 1) return false;
      alpha *= parseFloat(cs.opacity);
      if (alpha <= 0.05) return false;
    }
    return true;
  };
  /** The horizontal part of a box that no clipping or scrolling ancestor hides. */
  const clipX = (el, r, self) => {
    let left = r.left;
    let right = r.right;
    // an element's own words scroll inside it when it clips (a code block)
    for (let n = self ? el : up(el); n; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (cs.overflowX !== "visible") {
        const c = n.getBoundingClientRect();
        left = Math.max(left, c.left);
        right = Math.min(right, c.right);
      }
      if (cs.position === "fixed") break;
    }
    return right - left > 0.5 ? { left, right } : null;
  };
  const alphaOf = (c) => {
    const m = /rgba?\\(([^)]+)\\)/.exec(c || "");
    if (!m) return 0;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return p.length > 3 ? p[3] : 1;
  };
  /**
   * The ink of an svg: its box, or on a side its shapes leave mostly blank, the shapes' edge (each widened by half its
   * stroke). An svg without shapes counts with its box.
   */
  const SHAPES = "path, line, polyline, polygon, circle, ellipse, rect";
  const svgInk = (svg) => {
    const box = svg.getBoundingClientRect();
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const scale = vb && vb.width ? box.width / vb.width : 1;
    let l = Infinity;
    let r = -Infinity;
    for (const sh of svg.querySelectorAll(SHAPES)) {
      const cs = getComputedStyle(sh);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) continue;
      const b = sh.getBoundingClientRect();
      if (b.width <= 0 && b.height <= 0) continue;
      const half = cs.stroke && cs.stroke !== "none" ? (parseFloat(cs.strokeWidth) * scale) / 2 : 0;
      l = Math.min(l, b.left - half);
      r = Math.max(r, b.right + half);
    }
    // icons are drawn on one grid and stand by their box; a glyph that leaves more than a third of its box blank on a
    // side (a chevron, an arrow) stands by its ink on that side, which is where the eye sees it
    const third = box.width / 3;
    const left = r > l && l - box.left > third ? l : box.left;
    const right = r > l && box.right - r > third ? r : box.right;
    return { left, right, top: box.top, bottom: box.bottom, width: right - left, height: box.height };
  };
  const glyph = (btn) => {
    const icon = btn && (btn.shadowRoot ? deep(btn.shadowRoot) : []).find((e) => e.localName === "svg" || e.localName === "af-icon");
    const svg = icon && icon.localName === "af-icon" ? (icon.shadowRoot && icon.shadowRoot.querySelector("svg")) || icon : icon;
    return svg ? (svg.localName === "svg" ? svgInk(svg) : svg.getBoundingClientRect()) : btn ? btn.getBoundingClientRect() : null;
  };
  const textBox = (el) => {
    for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) {
      const range = document.createRange();
      range.selectNodeContents(n);
      return range.getBoundingClientRect();
    }
    return null;
  };

  // the app bar: brand mark (or the first thing of the narrow bar) and the last icon's glyph
  // a full screen layer over the app bar (the image studio) is measured against --af-edge itself
  const studio = deep(shell).find((e) => e.localName === "af-studio" && shown(e) && e.getBoundingClientRect().width > 0);
  const bar = shell.querySelector("af-toolbar");
  const header = bar && bar.shadowRoot && bar.shadowRoot.querySelector("header");
  if (!header && !studio) return null;
  const narrow = bar ? bar.getAttribute("size") === "narrow" : false;
  const icons = header ? deep(header.getRootNode()).filter((e) => e.localName === "af-icon-button" && shown(e) && e.getBoundingClientRect().width > 0) : [];
  const brand = bar && bar.shadowRoot && bar.shadowRoot.querySelector("af-brand-mark");
  let left = null;
  if (!header) left = null;
  else if (!narrow && brand) left = glyph(brand).left;
  else {
    const first = header.firstElementChild && [...header.children].find((c) => shown(c) && c.getBoundingClientRect().width > 0);
    left = first && first.localName === "af-icon-button" ? glyph(first).left : first && first.classList.contains("page-title") ? (textBox(first.querySelector("span")) || first.getBoundingClientRect()).left : first ? first.getBoundingClientRect().left : null;
  }
  const last = icons.at(-1);
  let right = last ? glyph(last).right : null;

  // the active page: the outlet's active layer, or the shell's boot screen
  const outlet = shell.querySelector("af-router-outlet");
  const scope = studio || (outlet && outlet.shadowRoot && outlet.shadowRoot.querySelector('section.layer[data-state="active"]')) || shell.querySelector("main .boot") || shell.querySelector("main");
  const sc = scope.getBoundingClientRect();
  if (studio) {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;width:var(--af-edge)";
    shell.appendChild(probe);
    const edge = probe.getBoundingClientRect().width;
    probe.remove();
    left = sc.left + edge;
    right = sc.right - edge;
  }
  // layers over the page: everything in them floats; a tooltip and a menu float only their own bubble, not the
  // control they wrap (an icon button sits inside its af-tooltip)
  const FLOAT = new Set(["af-toast", "af-toast-host", "af-dock", "af-sheet", "af-dialog", "af-drag-ghost"]);
  const BUBBLE = new Set(["af-tooltip", "af-menu"]);
  const inBubble = (el) => {
    for (let r = el.getRootNode(); r instanceof ShadowRoot; r = r.host.getRootNode()) if (BUBBLE.has(r.host.localName)) return true;
    return false;
  };
  const floats = (el) => {
    for (let n = up(el); n && n !== scope; n = up(n)) if (n instanceof Element && FLOAT.has(n.localName)) return true;
    return inBubble(el);
  };
  const MARK = 2.5;
  const label = (el) => {
    let host = el.getRootNode().host;
    // an icon is named by the control that holds it
    while (host && ["af-icon", "af-image"].includes(host.localName) && host.getRootNode().host) host = host.getRootNode().host;
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/)[0] : "";
    const text = (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 24);
    return (host ? host.localName + " " : "") + el.localName + cls + (text ? ' "' + text + '"' : "");
  };
  const inLink = (el) => {
    for (let n = up(el); n && n !== shell; n = up(n)) {
      if (!(n instanceof Element)) continue;
      if ((n.localName === "a" || (n.localName === "af-help" && n.hasAttribute("text"))) && (n.textContent || "").trim()) return true;
    }
    return false;
  };
  /** A step number or other marker drawn by ::before (a counter, a glyph): it stands at the start of the content box. */
  const markerOf = (el) => {
    const b = getComputedStyle(el, "::before");
    if (!b || b.display === "none" || ["none", "normal", '""', "''"].includes(b.content)) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
    const size = parseFloat(b.fontSize) || 16;
    return { left, right: left + size * 0.6, top: r.top, bottom: r.top + (parseFloat(b.lineHeight) || size * 1.25) };
  };
  /** Ink of one element: its own text, a picture or icon, or a border or fill that does not run to the panel edge. */
  const inkOf = (el, bounds) => {
    const out = [];
    const r = el.getBoundingClientRect();
    const words = () => {
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const t = range.getBoundingClientRect();
        if (t.width > 0.5) out.push({ el, r: t, kind: "text" });
      }
    };
    // a box without its own box (a slot showing its fallback words, display: contents) still shows its words
    if (r.width < 1 || r.height < 1) {
      if (getComputedStyle(el).display === "contents") words();
      return out;
    }
    const name = el.localName;
    // anything that runs to the panel edge is a bleed (a full width photo, a bar's fill), not ink on an edge;
    // a vertical hairline (a divider, the studio's grid) has no edge to align
    if (r.left <= bounds.left + 1 || r.right >= bounds.right - 1 || r.width < 1.5) return out;
    // a quiet button's box is its hover surface and stands on the content edge, its words sit inside by the
    // button's padding (owner 2026-12-14, "Fläche ragt links raus"; the alignment gate holds the CSS side)
    const owner = el.getRootNode().host;
    if (el.classList.contains("btn") && owner?.localName === "af-button" && /quiet/.test(owner.getAttribute("variant") || "")) out.push({ el, r, kind: "box" });
    // a frame switcher's thumbnail is a quiet button of pictures: its hover surface stands on the content edge like a quiet button's
    if (name === "a" && el.classList.contains("mini")) out.push({ el, r, kind: "box" });
    if (["img", "canvas", "video"].includes(name)) out.push({ el, r, kind: "picture" });
    // an icon inside a text link (the external mark after its words) runs with the words: it wraps where they wrap
    else if (name === "svg") out.push({ el, r: svgInk(el), kind: inLink(el) ? "text" : "picture" });
    else {
      words();
      const mark = markerOf(el);
      if (mark) out.push({ el, r: mark, kind: "text" });
      const cs = getComputedStyle(el);
      const side = (s) => parseFloat(cs["border" + s + "Width"]) >= 1 && cs["border" + s + "Style"] !== "none" && alphaOf(cs["border" + s + "Color"]) > 0.05;
      const upright = side("Left") || side("Right");
      const fill = alphaOf(cs.backgroundColor) > 0.05 || (cs.backgroundImage !== "none" && name !== "af-icon");
      // a ring drawn by a pseudo element (a chosen tile's ::after) lies on the box
      for (const pseudo of ["::before", "::after"]) {
        const p = getComputedStyle(el, pseudo);
        if (p.display === "none" || p.content === "none" || p.content === "normal" || parseFloat(p.opacity) < 0.05 || p.visibility === "hidden") continue;
        if (p.position === "absolute" && (parseFloat(p.width) < 1 || parseFloat(p.height) < 1)) continue;
        const line = (w, st, c) => parseFloat(w) >= 1 && st !== "none" && alphaOf(c) > 0.05;
        const shadow = p.boxShadow !== "none" && alphaOf(p.boxShadow.match(/rgba?\\([^)]*\\)/)?.[0] || "") > 0.05;
        if (shadow || line(p.outlineWidth, p.outlineStyle, p.outlineColor) || line(p.borderLeftWidth, p.borderLeftStyle, p.borderLeftColor)) out.push({ el, r, kind: "box" });
      }
      // a ring drawn as an outline (a chosen tile) is ink around the box
      const ring = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1 && alphaOf(cs.outlineColor) > 0.05 && !el.matches(":focus-visible");
      if (ring) {
        const o = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset || "0");
        out.push({ el, r: { left: r.left - o, right: r.right + o, top: r.top - o, bottom: r.bottom + o, width: r.width + 2 * o, height: r.height + 2 * o }, kind: "box" });
      }
      // kinds: a rule (a hairline, a top or bottom line); a bordered or filled box; a hover fill under the pointer (a state)
      if (r.height <= 2.5) out.push({ el, r, kind: "rule" });
      else if (upright || fill) out.push({ el, r, kind: !upright && el.matches(":hover") ? "state" : "box" });
      else if (side("Top") || side("Bottom")) out.push({ el, r, kind: "rule" });
    }
    return out;
  };
  const collect = (root, bounds, skipFloats) => {
    const tree = (el) => [el, ...deep(el), ...(el.shadowRoot ? deep(el.shadowRoot) : [])];
    // a slot brings the elements assigned to it (a sheet's header, body and footer are slotted)
    const els = tree(root)
      .flatMap((el) => (el.localName === "slot" ? [el, ...el.assignedElements({ flatten: true }).flatMap(tree)] : [el]))
      // a tooltip or menu bubble floats over a sheet too
      .filter((el) => !(skipFloats ? floats(el) : inBubble(el)) && shown(el));
    // a picture that runs to the panel edge bleeds, and what lies on it (a chip, a label) belongs to the picture
    const bleeds = els
      .filter((el) => ["img", "canvas", "video"].includes(el.localName))
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 1 && (r.left <= bounds.left + 1 || r.right >= bounds.right - 1));
    const onBleed = (r) => bleeds.some((b) => r.left >= b.left - 0.5 && r.right <= b.right + 0.5 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5);
    const ink = [];
    for (const el of els) {
      for (const { r, kind } of inkOf(el, bounds)) {
        if (onBleed(r)) continue;
        const x = clipX(el, r, kind === "text");
        if (!x) continue;
        // a tab's mark runs a hair (--af-space-0) past its word on both sides: on a page edge it counts as on it
        if (kind === "rule" && left !== null && x.left < left && x.left >= left - MARK) x.left = left;
        if (kind === "rule" && right !== null && x.right > right && x.right <= right + MARK) x.right = right;
        ink.push({ left: x.left, right: x.right, what: label(el), kind });
      }
    }
    return ink;
  };
  const ink = collect(scope, sc, true);
`;
