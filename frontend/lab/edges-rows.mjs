/**
 * The edges gate, in-page part two (lab/gates/edges.mjs): the rows of top-level blocks of the page and of an open sheet
 * or dialog. Joined with part one (edges-ink.mjs) into `inPage`, which runs in the browser as source.
 */
import { INK } from "./edges-ink.mjs";

/**
 * Runs in the page: the app bar's edges, the ink of the active page and the insets of an open sheet or dialog.
 * Self-contained, because it is passed to the browser as source.
 */
export const inPage = `() => {${INK}
  // the top-level blocks: from the page down, a box that runs past an edge (a bleed, a padded column, a hung icon
  // button) gives way to its children; the first boxes inside the edges that carry ink are the blocks. A block that
  // is mostly one picture counts with the picture's box (a picture centred in a wide box is not on the edges).
  // Two places hold a picture shown whole by design, measured and named instead of skipped:
  //   the studio's stage: a ground that runs from panel side to panel side, the picture fitted into its middle;
  //   a frame's preview drawn to scale (af-frame): centred between the edges with its caption.
  const kids = (el) => [...(el.shadowRoot || el).children].flatMap((c) => (c.localName === "slot" ? c.assignedElements({ flatten: true }) : [c]));
  // what lies on a picture (a chip, a name, a frame on the wall photo) belongs to the picture
  const holds = (c, e) => {
    for (let n = e; n; n = up(n)) if (n === c) return true;
    return false;
  };
  const onPicture = (pictures, c, r) => pictures.some((p) => !holds(c, p.e) && r.left >= p.r.left - 0.5 && r.right <= p.r.right + 0.5 && r.top >= p.r.top - 0.5 && r.bottom <= p.r.bottom + 0.5);
  /** The box of an element's own words, slotted words included. */
  const wordsOf = (el) => {
    const nodes = [...el.childNodes, ...(el.shadowRoot ? el.shadowRoot.childNodes : [])].flatMap((n) => (n.localName === "slot" ? n.assignedNodes({ flatten: true }) : [n]));
    const rects = nodes
      .filter((n) => n.nodeType === 3 && n.textContent.trim())
      .map((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return range.getBoundingClientRect();
      })
      .filter((t) => t.width > 0.5);
    if (!rects.length) return null;
    return { top: Math.min(...rects.map((t) => t.top)), bottom: Math.max(...rects.map((t) => t.bottom)), left: Math.min(...rects.map((t) => t.left)), right: Math.max(...rects.map((t) => t.right)) };
  };
  const surface = (el) => {
    const cs = getComputedStyle(el);
    const line = ["Left", "Right", "Top", "Bottom"].some((sd) => parseFloat(cs["border" + sd + "Width"]) >= 1 && cs["border" + sd + "Style"] !== "none" && alphaOf(cs["border" + sd + "Color"]) > 0.05);
    // a list row is one surface with its rule and hover fill, the first row of a list too (it has no rule above)
    const row = el.localName === "af-list-item" || [...(el.shadowRoot || el).children].some((k) => k.localName === "af-list-item" && Math.abs(k.getBoundingClientRect().width - el.getBoundingClientRect().width) <= 1);
    return row || line || alphaOf(cs.backgroundColor) > 0.05 || cs.boxShadow !== "none";
  };
  /** The rows of top-level blocks inside root between the edges left and right; bounds is the panel. */
  const rowsIn = (root, left, right, bounds, skipFloats) => {
  const blocks = [];
    const stages = [];
    const pictures = deep(root.shadowRoot || root)
      .filter((e) => ["img", "canvas", "video"].includes(e.localName) && shown(e))
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter((p) => p.r.width > 1);
  // the box whose children a block is: a grid's cards share one lane, so a short last row is no short grid
  const lanes = new Map();
  const visit = (el, depth) => {
    if (!lanes.has(el)) lanes.set(el, { id: lanes.size, strip: el instanceof Element && /auto|scroll/.test(getComputedStyle(el).overflowX) });
    const lane = lanes.get(el).id;
    for (const c of kids(el)) {
      if (["style", "script", "template", "link"].includes(c.localName) || (skipFloats && (FLOAT.has(c.localName) || floats(c))) || !shown(c)) continue;
      const r = c.getBoundingClientRect();
      const contents = getComputedStyle(c).display === "contents";
      if (!contents && (r.width < 1 || r.height < 1)) continue;
      // an icon is a leaf: it counts with its ink, even when its box hangs past an edge
      if (c.localName === "svg") {
        const g = svgInk(c);
        if (g.right - g.left > 0.5 && !onPicture(pictures, c, r)) blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: g.left, right: g.right, what: label(c), picture: null });
        continue;
      }
      if (studio && c.classList.contains("stage")) {
        stages.push({ left: r.left, right: r.right, bleeds: r.left <= bounds.left + 1 && r.right >= bounds.right - 1 });
        continue;
      }
      const pic = contents
        ? null
        : [c, ...deep(c.shadowRoot || c)]
            .filter((e) => ["img", "canvas", "video", "af-frame"].includes(e.localName) && shown(e))
            .map((e) => Object.assign(e.getBoundingClientRect().toJSON(), { kind: e.localName }))
            .find((p) => p.width * p.height >= 0.5 * r.width * r.height);
      // the element is the picture (a photo, a tile), not a page that holds a large one
      const isPicture = !!pic && pic.width * pic.height >= 0.85 * r.width * r.height;
      const past = r.left < left - 1 || r.right > right + 1;
      // a strip that scrolls from panel side to panel side (more tiles than the row holds) bleeds like a full photo
      const cs = getComputedStyle(c);
      if (r.left <= bounds.left + 1 && r.right >= bounds.right - 1 && /auto|scroll/.test(cs.overflowX) && c.scrollWidth > c.clientWidth + 1) {
        blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: r.left, right: r.right, what: label(c) + " (scrolling strip)", picture: null });
        continue;
      }
      // a picture that runs past an edge is a bleed: its row reaches that edge
      if (past && isPicture && (pic.left < left - 1 || pic.right > right + 1) && !onPicture(pictures, c, r)) {
        blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: r.left, right: r.right, what: label(c) + " (bleed)", picture: null });
        continue;
      }
      if (contents || past) {
        // a control hung past the edge by its padding (a quiet button) counts with its words
        const words = past ? wordsOf(c) : null;
        const before = blocks.length;
        if (words && words.left >= left - 1 && words.right <= right + 1) blocks.push({ lane, tag: c.localName, top: words.top, bottom: words.bottom, left: words.left, right: words.right, what: label(c) + " (words)", picture: null, ragged: true });
        if (depth < 60) visit(c, depth + 1);
        // a pane that runs past one edge only (a rail or a preview flush with the panel side) is one column: its
        // blocks stand as one beside the other panes, whatever their own heights
        if (!contents && r.left < left - 1 !== r.right > right + 1 && blocks.length > before) {
          const inner = blocks.splice(before);
          const end = inner.reduce((a, b) => (b.right > a.right ? b : a));
          // a pane with its own ground that runs to the panel side (a preview on a sunken surface) is a surface of
          // its own: it bleeds, and its content keeps the pane's padding, not the page edges
          const ground = getComputedStyle(c);
          const toSide = r.left <= bounds.left + 1 || r.right >= bounds.right - 1;
          if (toSide && alphaOf(ground.backgroundColor) > 0.05) {
            blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: r.left, right: r.right, what: label(c) + " (pane on its own ground)", picture: null });
            continue;
          }
          blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: Math.min(...inner.map((b) => b.left)), right: end.right, what: label(c) + " (pane: " + inner[0].what + ")", picture: null, ragged: !!end.ragged });
        }
        continue;
      }
      // a label placed by data (a chart's marker) or anything else laid over its box follows its box, not the edges
      if (onPicture(pictures, c, r) || getComputedStyle(c).position === "absolute" || !collect(c, bounds, skipFloats).length) continue;
      // a plain box from edge to edge only holds the blocks: its rows are judged one by one (a centred group
      // inside a full width row is the same narrow column). A surface (a card, a list row with its rule) keeps its
      // own inner padding and stays one block, and so does a component (a meter, a register): it lays out its own
      // insides; a view's host is the page, not a component.
      const component = c.localName.includes("-") && !c.localName.startsWith("af-view");
      if (!pic && !component && !surface(c) && Math.abs(r.left - left) <= 1 && Math.abs(r.right - right) <= 1 && depth < 60) {
        const before = blocks.length;
        const words = wordsOf(c);
        const mark = markerOf(c);
        if (mark) blocks.push({ lane, tag: c.localName, top: mark.top, bottom: mark.bottom, left: mark.left, right: mark.right, what: label(c) + " (marker)", picture: null, ragged: true });
        if (words) blocks.push({ lane, tag: c.localName, top: words.top, bottom: words.bottom, left: words.left, right: words.right, what: label(c) + " (words)", picture: null, ragged: true });
        visit(c, depth + 1);
        // a numbered step: what stands under its first line on the text column hangs from the number, like the text
        if (mark && blocks.length > before + 1) {
          const inner = blocks.slice(before + 1);
          const column = Math.min(...inner.map((b) => b.left));
          for (const b of inner) if (Math.abs(b.left - column) <= 1) Object.assign(b, { left: mark.left, what: b.what + " (under its number)" });
        }
        if (blocks.length > before) continue;
      }
      // a block counts with its ink (words, glyphs, a fill or a border), not with its hit box: a quiet tab or link
      // whose padding reaches the edge while its word starts 6 px further in is not on the edge to the eye
      const inked = pic ? [] : collect(c, bounds, skipFloats).filter((i) => i.kind !== "state");
      // a picture counts with its box, or with the ring around it (a chosen tile)
      const rings = pic ? collect(c, bounds, skipFloats).filter((i) => i.kind === "box") : [];
      const box = pic
        ? { left: Math.min(Math.max(pic.left, r.left), ...rings.map((i) => i.left)), right: Math.max(Math.min(pic.right, r.right), ...rings.map((i) => i.right)) }
        : inked.length
          ? { left: Math.min(...inked.map((i) => i.left)), right: Math.max(...inked.map((i) => i.right)) }
          : r;
      // a block that ends in running words has a ragged right side: its words wrap where they wrap
      // (a help mark after its words is part of the line: it wraps with them)
      const words = inked.filter((i) => !/^af-help /.test(i.what));
      const ragged = !pic && words.length > 0 && words.reduce((a, b) => (b.right > a.right ? b : a)).kind === "text";
      // an empty state's statement (af-empty, tier page) is one centred column by design: the block holds it
      const statement = !pic && [c, ...deep(c.shadowRoot || c)].some((e) => e.localName === "af-empty" && e.getAttribute("tier") !== "section" && shown(e));
      blocks.push({ lane, tag: c.localName, top: r.top, bottom: r.bottom, left: box.left, right: box.right, what: label(c) + (pic ? " (picture)" : ""), picture: pic ? { kind: pic.kind, height: pic.height, room: r.height } : null, ragged, statement });
    }
  };
    visit(root, 0);
  // rows: blocks that share a vertical band stand side by side
  const rows = [];
  for (const b of blocks.sort((x, y) => x.top - y.top)) {
    const row = rows.find((w) => b.top < w.bottom - 1 && b.bottom > w.top + 1);
    if (row) {
      row.top = Math.min(row.top, b.top);
      row.bottom = Math.max(row.bottom, b.bottom);
      row.blocks.push(b);
    } else rows.push({ top: b.top, bottom: b.bottom, blocks: [b] });
  }
  const rowBoxes = rows.map((w) => {
    const l = w.blocks.reduce((a, b) => (b.left < a.left ? b : a));
    const r = w.blocks.reduce((a, b) => (b.right > a.right ? b : a));
    const only = w.blocks.length === 1 ? w.blocks[0] : null;
    // repeated items (cards, tiles, columns): two blocks of one kind side by side in one box, not running words
    // controls of different kinds side by side (a search field beside selects) are a toolbar at their own width, not a
    // grid that should fill the row; controls of one kind (a row of identical buttons or fields) stay repeated items
    const CONTROL = /^af-(filter-select|filter-register|field|button|icon-button|segmented|checkbox|switch)$/;
    const toolbar = new Set(w.blocks.filter((b) => CONTROL.test(b.tag)).map((b) => b.tag)).size > 1;
    const items = w.blocks.filter((b) => !b.ragged && !(toolbar && CONTROL.test(b.tag)));
    const twin = items.find((b) => items.some((o) => o !== b && o.lane === b.lane && o.tag === b.tag));
    const repeated = !!twin;
    // a strip that scrolls sideways keeps its items at their size and starts at the left edge, full or not
    const strip = !!twin && [...lanes.values()].some((v) => v.id === twin.lane && v.strip);
    // a grid whose columns fill the box (auto-fill) and that holds fewer items than columns: the items keep their width
    const grid = twin && [...lanes.entries()].find(([, v]) => v.id === twin.lane)?.[0];
    const tracks = grid?.nodeType === 1 && getComputedStyle(grid).display === "grid" ? getComputedStyle(grid).gridTemplateColumns.split(" ").filter((v) => parseFloat(v) > 0).length : 0;
    const open = tracks > w.blocks.length;
    return { top: w.top, left: l.left, leftWhat: l.what, right: r.right, rightWhat: r.what, ragged: !!r.ragged, count: w.blocks.length, lane: w.blocks.every((b) => b.lane === w.blocks[0].lane) ? w.blocks[0].lane : null, repeated, strip, open, picture: only ? only.picture : null, statement: !!only?.statement };
  });
    return { rows: rowBoxes, stages };
  };
  const page = left !== null && right !== null ? rowsIn(scope, left, right, sc, true) : { rows: [], stages: [] };
  // content sets the outer edges: a hairline from edge to edge (a stepper's rule, a section line) is no content
  const solid = ink.filter((i) => i.kind !== "rule");
  const minL = (solid.length ? solid : ink).reduce((a, b) => (b.left < a.left ? b : a), { left: Infinity });
  const maxR = (solid.length ? solid : ink).reduce((a, b) => (b.right > a.right ? b : a), { right: -Infinity });
  const outside = left === null || right === null ? [] : ink.filter((i) => i.left < left - 1 || i.right > right + 1).slice(0, 12);

  // an open sheet or dialog: its content edge is the inset of its leftmost ink from the panel (a fill that runs to a
  // panel side is a bleed), the same inset on the right; every row inside starts on one of them or ends on the other
  const sheets = deep(shell).filter((e) => (e.localName === "af-sheet" || e.localName === "af-dialog") && e.hasAttribute("open"));
  const sheet = sheets.at(-1);
  let sheetBox = null;
  if (sheet) {
    const p = sheet.shadowRoot.querySelector(".panel");
    const pr = p.getBoundingClientRect();
    const bounds = { left: pr.left, right: pr.right };
    // the grip's handle is a centred bar, not content (a bottom sheet's header sits in the grip)
    const parts = [...p.children]
      .flatMap((c) => (c.classList.contains("grip") ? [...c.children].filter((k) => !k.classList.contains("handle")) : [c]))
      .filter((c) => shown(c) && c.getBoundingClientRect().height > 0);
    // words, pictures and icons set the content edge; a rule or a hover fill may reach past it
    const sink = parts.flatMap((part) => collect(part, bounds, false)).filter((i) => i.kind !== "rule" && i.kind !== "state");
    if (sink.length) {
      const inset = Math.min(...sink.map((i) => i.left)) - pr.left;
      const l = pr.left + inset;
      const r = pr.right - inset;
      const inner = { rows: [], stages: [] };
      for (const part of parts) inner.rows.push(...rowsIn(part, l, r, bounds, false).rows);
      // the footer's actions end on the right content edge
      const foot = parts.find((c) => c.localName === "footer");
      const footInk = foot ? collect(foot, bounds, false).filter((i) => i.kind !== "rule" && i.kind !== "state") : [];
      const footRight = footInk.length ? Math.max(...footInk.map((i) => i.right)) : null;
      const out = sink.filter((i) => i.left < l - 1 || i.right > r + 1).slice(0, 12);
      const first = sink.reduce((a, b) => (b.left < a.left ? b : a));
      const last = sink.reduce((a, b) => (b.right > a.right ? b : a));
      sheetBox = { panel: bounds, inset, edges: { left: l, right: r }, rows: inner.rows, outside: out, right: last.right, leftWhat: first.what, rightWhat: last.what, footRight };
    } else sheetBox = { panel: bounds, inset: null, edges: null, rows: [], outside: [], right: null };
  }
  return { width: innerWidth, narrow, studio: !!studio, edges: { left, right }, ink: { left: minL.left, leftWhat: minL.what, right: maxR.right, rightWhat: maxR.what, count: ink.length }, outside, rows: page.rows, stages: page.stages, sheet: sheetBox };
}`;
