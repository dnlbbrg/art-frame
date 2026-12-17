/* global $ -- the page's shortcut into the lab root's shadow tree, set by the bundle */
/**
 * Runs in the page (a lab file, not panel code): the measuring of lab/component-look.mjs. Every function is passed to
 * the browser as source, so each one is self-contained; `$` is the page's shortcut into the lab root's shadow tree.
 */

/** Runs in the page: the month with the given props. */
export const setupPage = ([days, legend, candidates]) => {
  const m = $("#month");
  Object.assign(m, { month: "2026-12", today: "2026-12-16", days, legend, hint: "Tippe auf einen Tag" });
  const p = $("#picker");
  Object.assign(p, { label: "Wenn dieser Eintrag aktiv ist", candidates, value: "person.kim", placeholder: "Eintrag wählen" });
  return Promise.all([m.updateComplete, p.updateComplete]);
};

/** Runs in the page: today's underline against the bar of every combination, and the grid against its box. */
export const measureMonth = async () => {
  const m = $("#month");
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;height:var(--af-space-2)";
  $("#stage").append(probe);
  const space2 = probe.getBoundingClientRect().height;
  probe.remove();
  const rows = [];
  for (let d = 1; d <= 16; d++) {
    for (const today of [false, true]) {
      m.today = today ? `2026-12-${String(d).padStart(2, "0")}` : "2026-11-30";
      await m.updateComplete;
      const cell = m.shadowRoot.querySelector(`[data-date="2026-12-${String(d).padStart(2, "0")}"]`);
      const num = cell.querySelector(".num").getBoundingClientRect();
      const track = cell.querySelector(".track").getBoundingClientRect();
      const day = cell.getBoundingClientRect();
      const bars = [...cell.querySelectorAll(".track i")].map((b) => b.getBoundingClientRect());
      rows.push({
        d,
        today,
        gap: track.top - num.bottom,
        trackTop: track.top,
        underlineW: parseFloat(getComputedStyle(cell.querySelector(".num")).borderBottomWidth),
        inside: bars.every((b) => b.left >= track.left - 0.5 && b.right <= track.right + 0.5 && b.top >= day.top && b.bottom <= day.bottom),
        trackInDay: track.left >= day.left && track.right <= day.right && track.top >= day.top && track.bottom <= day.bottom,
      });
    }
  }
  m.today = "2026-12-16";
  await m.updateComplete;
  const host = m.getBoundingClientRect();
  const grid = m.shadowRoot.querySelector('[role="grid"]');
  const sample = m.shadowRoot.querySelector(".legend .sample").getBoundingClientRect();
  const probe2 = document.createElement("div");
  probe2.style.cssText = "position:absolute;visibility:hidden;width:var(--af-space-6)";
  $("#stage").append(probe2);
  const sampleWanted = probe2.getBoundingClientRect().width;
  probe2.remove();
  return {
    space2,
    rows,
    overflow: Math.max(0, grid.scrollWidth - host.width),
    // the grid against the box that holds the month (a sheet body or a page column), not against itself
    over: Math.max(host.right, ...[...m.shadowRoot.querySelectorAll(".day")].map((b) => b.getBoundingClientRect().right)) - $("#stage").getBoundingClientRect().right,
    sample: sample.width,
    sampleWanted,
  };
};

/** Runs in the page: how a focused day draws its ring and whether the scroll area around it clips it. */
export const measureFocusRing = async (kind) => {
  const el = kind.startsWith("day:")
    ? $("#month").shadowRoot.querySelector(`button.day[data-date="${kind.slice(4)}"]`)
    : $("#picker").shadowRoot.querySelector("af-list-item[radio]").shadowRoot.querySelector(".row");
  el.focus({ focusVisible: true });
  await new Promise((r) => requestAnimationFrame(r));
  const cs = getComputedStyle(el);
  const ring = el.getBoundingClientRect();
  const off = parseFloat(cs.outlineOffset) || 0;
  const w = cs.outlineStyle === "none" ? 0 : parseFloat(cs.outlineWidth);
  const drawn = { left: ring.left - off - w, right: ring.right + off + w, top: ring.top - off - w, bottom: ring.bottom + off + w };
  // the nearest ancestor (through shadow roots and slots) that clips: the visible box of every one must hold the ring
  const clips = [];
  for (let n = el; n; n = n.assignedSlot || n.parentNode || n.host) {
    if (n.nodeType !== 1) continue;
    const o = getComputedStyle(n);
    if (n !== el && (/(auto|scroll|hidden|clip)/.test(o.overflowX) || /(auto|scroll|hidden|clip)/.test(o.overflowY))) {
      const r = n.getBoundingClientRect();
      clips.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, what: n.localName + (n.className ? "." + n.className : "") });
    }
  }
  const cut = clips.filter((c) => drawn.left < c.left - 0.5 || drawn.right > c.right + 0.5 || drawn.top < c.top - 0.5 || drawn.bottom > c.bottom + 0.5).map((c) => c.what);
  return { outline: cs.outlineStyle, width: w, cut };
};

/** The edges of the open dialog, in one page evaluation. */
export const measureDialog = () => {
  const sheet = $("#picker").shadowRoot.querySelector("af-sheet");
  const sr = sheet.shadowRoot;
  const textBox = (el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const b = [...r.getClientRects()].filter((x) => x.width > 0.5);
    return { left: Math.min(...b.map((x) => x.left)), right: Math.max(...b.map((x) => x.right)) };
  };
  const panel = sr.querySelector(".panel").getBoundingClientRect();
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:var(--af-space-6)";
  sr.querySelector(".panel").append(probe);
  const inset = probe.getBoundingClientRect().width;
  probe.remove();
  const picker = $("#picker").shadowRoot;
  const title = textBox(sr.querySelector("h2"));
  const field = picker.querySelector("af-field");
  const f = field.getBoundingClientRect();
  const areas = [...picker.querySelectorAll(".area")].map((a) => textBox(a));
  const rows = [...picker.querySelectorAll("af-list-item[radio]")].map((row) => {
    const icon = row.querySelector("af-icon").shadowRoot.querySelector("svg").getBoundingClientRect();
    const meta = textBox(row.querySelector('[slot="meta"]'));
    const name = row.getBoundingClientRect();
    return { icon: icon.left, meta: meta.right, left: name.left, right: name.right };
  });
  const body = sr.querySelector(".body");
  return {
    inset,
    panel: { left: panel.left, right: panel.right },
    title: title.left,
    field: { left: f.left, right: f.right },
    areas: areas.map((a) => a.left),
    icons: rows.map((r) => r.icon),
    metas: rows.map((r) => r.meta),
    rows: rows.map((r) => [r.left, r.right]),
    overflowX: body.scrollWidth - body.clientWidth,
    viewport: innerWidth,
  };
};
