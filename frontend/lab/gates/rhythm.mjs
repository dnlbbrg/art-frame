/**
 * Gate "rhythm" (spacing and text sizes must be consistent: headings and sub-headings must differ, and no
 * superfluous empty space). In a rendered lab state it measures the
 * sections of every info column (`.sec`, and `.sec-row`, a disclosure row standing as a section) and fails when
 *
 *   a. a section heading (`.section-heading`, else the first h2 in the section) and a sub-heading in it
 *      (`.sub-heading`, h3) have the same computed font-size and font-weight;
 *   b. the gaps between consecutive sections of one column differ by more than 0.5 px: the last content of a section
 *      to the next divider, and the divider to the section heading;
 *   c. an empty vertical run inside a section (no text, picture, control or rule in it) is longer than the section
 *      gap token --af-info-gap read from the section.
 *
 * "Content" is ink: an element with its own text, a picture, icon, control or list row box, a kid-less element with a
 * fill, and every visible border. Padding, margins and empty placeholders are not ink, so a void shows up as a run. The contract behind
 * it is the design system (tokens --af-type-section, --af-type-sub and --af-info-*).
 * serve-and-shoot.mjs runs it on every shot, like the alignment gate.
 */

/**
 * Runs in the page (or in a test DOM): every finding of a, b and c as a string, plus how much was measured.
 * Self-contained, because the lab runner passes its source to the browser.
 */
export function collect(doc) {
  const TOL = 0.5;
  // boxes that are content as a whole: pictures, icons, controls, and a list row (its inset belongs to the row)
  const REPLACED = new Set(["img", "svg", "canvas", "video", "af-image", "af-icon", "input", "select", "textarea", "button", "af-list-item"]);
  const all = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(doc);
  const up = (n) => n.parentNode ?? n.host ?? null;
  const panel = doc.querySelector("artframe-studio-panel");
  const resting = [...(panel?.shadowRoot?.querySelector("af-router-outlet")?.shadowRoot?.querySelectorAll('section.layer:not([data-state="active"])') ?? [])];
  const shown = (el) => {
    for (let n = el; n; n = up(n)) {
      if (n.nodeType !== 1) continue;
      if (n.hasAttribute("inert") || n.hasAttribute("hidden") || resting.includes(n)) return false;
      if (n.localName === "af-kit-view") return false;
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
    }
    return true;
  };
  const px = (n) => Math.round(n * 10) / 10;
  const label = (el) => (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 32) || el.localName;
  const kids = (el) => [...el.children, ...(el.shadowRoot ? el.shadowRoot.children : [])];
  /** Every element below `root`, through shadow roots, in tree order. */
  const deep = (root) => {
    const out = [];
    const go = (el) => {
      for (const k of kids(el)) {
        out.push(k);
        go(k);
      }
    };
    go(root);
    return out;
  };
  const transparent = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  /** The vertical extents of the ink below `root` ([top, bottom] pairs); the root's own border is its divider. */
  const ink = (root) => {
    const spans = [];
    const visit = (el) => {
      if (!shown(el)) return;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      // a help mark is its glyph: the 28 px hit box of its link hangs past the line it stands in and is no ink
      const helpHit = el.getRootNode()?.host?.localName === "af-help";
      const replaced = !helpHit && (REPLACED.has(el.localName) || (el.localName === "a" && el.hasAttribute("href")));
      const filled = kids(el).length === 0 && (!transparent(cs.backgroundColor) || (cs.backgroundImage && cs.backgroundImage !== "none"));
      // an inline element (a headline that runs into its sentence) stands in its lines: the line box, not the content area that is shorter by the leading, is its extent
      const lh = parseFloat(cs.lineHeight);
      const lines = cs.display === "inline" && Number.isFinite(lh) ? [...el.getClientRects()].filter((q) => q.width > 0 && q.height > 0) : [];
      if ((text || replaced || filled) && r.height > 0 && r.width > 0) {
        if (lines.length) for (const q of lines) spans.push([q.top - Math.max(0, lh - q.height) / 2, q.bottom + Math.max(0, lh - q.height) / 2]);
        else spans.push([r.top, r.bottom]);
      }
      for (const [side, edge] of [
        ["Top", r.top],
        ["Bottom", r.bottom],
      ]) {
        const w = parseFloat(cs[`border${side}Width`]) || 0;
        if (w > 0 && cs[`border${side}Style`] !== "none" && !transparent(cs[`border${side}Color`]) && r.width > 0) spans.push(side === "Top" ? [edge, edge + w] : [edge - w, edge]);
      }
      if (el.localName === "svg" || el.localName === "af-icon" || el.localName === "af-image") return;
      for (const k of kids(el)) visit(k);
    };
    for (const k of kids(root)) visit(k);
    return spans.sort((a, b) => a[0] - b[0]);
  };
  const font = (el) => {
    const cs = getComputedStyle(el);
    return { size: parseFloat(cs.fontSize), weight: String(cs.fontWeight) };
  };

  const out = { headings: [], gaps: [], runs: [], measured: { sections: 0, subs: 0, pairs: 0 } };
  const sections = all.filter((el) => el.matches?.(".sec, .sec-row") && shown(el));
  const byParent = new Map();
  for (const sec of sections) {
    out.measured.sections += 1;
    const inside = deep(sec).filter(shown);
    const heading = inside.find((el) => el.matches(".section-heading")) ?? inside.find((el) => el.localName === "h2") ?? null;
    // the divider's lower edge: the section's own border is not part of the gap below it
    const top = sec.getBoundingClientRect().top + (parseFloat(getComputedStyle(sec).borderTopWidth) || 0);
    const name = heading ? label(heading) : label(sec);

    // a. the sub-headings against the section heading
    if (heading) {
      const h = font(heading);
      for (const sub of inside.filter((el) => el !== heading && el.matches(".sub-heading, h3"))) {
        out.measured.subs += 1;
        const s = font(sub);
        if (Math.abs(s.size - h.size) <= TOL && s.weight === h.weight) out.headings.push(`section "${name}": the heading and the sub-heading "${label(sub)}" are both ${px(h.size)} px ${h.weight}`);
      }
    }

    // c. empty vertical runs inside the section
    const gapToken = parseFloat(getComputedStyle(sec).getPropertyValue("--af-info-gap"));
    const spans = ink(sec);
    let edge = top;
    for (const [a, b] of spans) {
      if (Number.isFinite(gapToken) && a - edge > gapToken + TOL)
        out.runs.push(`section "${name}": ${px(a - edge)} px empty between y ${px(edge)} and ${px(a)}, more than the section gap ${px(gapToken)} px`);
      edge = Math.max(edge, b);
    }

    const parent = sec.parentElement ?? sec.getRootNode().host ?? null;
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push({
      sec,
      top,
      name,
      end: spans.length ? Math.max(...spans.map((s) => s[1])) : null,
      head: heading ? heading.getBoundingClientRect().top - top : null,
      firstInk: spans.length ? spans[0][0] - top : null,
      heading,
    });
  }

  // b. the gaps between consecutive sections of one column
  for (const [parent, list] of byParent) {
    const before = [];
    for (let i = 1; i < list.length; i += 1) {
      const a = list[i - 1];
      const b = list[i];
      // consecutive: no other shown element between the two sections
      let n = a.sec.nextElementSibling;
      while (n && n !== b.sec && !shown(n)) n = n.nextElementSibling;
      if (n !== b.sec || a.end === null) continue;
      out.measured.pairs += 1;
      // to the divider's upper edge
      before.push({ v: b.top - (parseFloat(getComputedStyle(b.sec).borderTopWidth) || 0) - a.end, what: `"${a.name}" to the divider of "${b.name}"` });
    }
    const heads = list.filter((s) => s.head !== null && s.firstInk !== null && Math.abs(s.firstInk - s.head) <= TOL).map((s) => ({ v: s.head, what: `divider to "${s.name}"` }));
    for (const [kind, vals] of [
      ["last content to divider", before],
      ["divider to heading", heads],
    ]) {
      if (vals.length < 2) continue;
      const vs = vals.map((x) => x.v);
      if (Math.max(...vs) - Math.min(...vs) <= TOL) continue;
      const common = vs.map((x) => vs.filter((y) => Math.abs(y - x) <= TOL).length);
      const base = vs[common.indexOf(Math.max(...common))];
      const off = vals.filter((x) => Math.abs(x.v - base) > TOL).map((x) => `${x.what} ${px(x.v)} px`);
      const where = parent
        ? `${parent.getRootNode().host?.localName ?? ""} ${parent.localName}${typeof parent.className === "string" && parent.className.trim() ? "." + parent.className.trim().split(/\s+/)[0] : ""}`.trim()
        : "page";
      out.gaps.push(`${where}: ${kind} is ${px(base)} px, but ${off.join(", ")}`);
    }
  }
  return out;
}

/** The source the lab runners evaluate in the page. */
export const inPage = `() => (${collect.toString()})(document)`;

/** Every finding as one failure string. */
export const failures = (found) => [...found.headings, ...found.gaps, ...found.runs];

export default {
  name: "rhythm",
  async run(page) {
    if (!page?.evaluate) return [];
    return failures(await page.evaluate(`(${inPage})()`));
  },
};
