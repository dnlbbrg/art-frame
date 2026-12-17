/**
 * Gate "frame-detail-edges". On the two column frame detail the info column has one left and one right edge: every
 * section hairline (the "Gerätedaten" row's too) runs from one to the other, the statement of a frame that never
 * reported stands inside the column at its left edge, and the actions of stacked notices end on one right edge with
 * their guide mark inside the sentence, never beside the button. Without a page it passes; with a page it measures the
 * live frame detail and skips any other screen.
 *
 *   node lab/gates/frame-detail-edges.mjs --prove     every rule proved once on a clean and a broken snapshot
 */
import { fileURLToPath } from "node:url";

const TOLERANCE = 1;

/** The measured screen as a list of failures. `m` comes from `inPage`. */
export function checkMeasured(m) {
  const fails = [];
  for (const line of m.lines) {
    if (Math.abs(line.left - m.column.left) > TOLERANCE || Math.abs(line.right - m.column.right) > TOLERANCE) {
      fails.push(`the hairline of ${line.name} runs x ${Math.round(line.left)} to ${Math.round(line.right)}, the column x ${Math.round(m.column.left)} to ${Math.round(m.column.right)}`);
    }
  }
  const never = m.never;
  if (never) {
    if (never.left < m.column.left - TOLERANCE || never.right > m.column.right + TOLERANCE)
      fails.push(`the never reported statement sticks out of the column (x ${Math.round(never.left)} to ${Math.round(never.right)})`);
    if (never.headLeft - m.column.left > TOLERANCE) fails.push(`the never reported headline starts ${Math.round(never.headLeft - m.column.left)} px right of the column edge`);
    if (never.buttonLeft !== null && never.buttonLeft - m.column.left > TOLERANCE)
      fails.push(`the never reported button starts ${Math.round(never.buttonLeft - m.column.left)} px right of the column edge`);
  }
  if (m.noticeActions.length > 1) {
    const rights = m.noticeActions.map((a) => a.right);
    if (Math.max(...rights) - Math.min(...rights) > TOLERANCE)
      fails.push(`stacked notices have ${new Set(rights.map(Math.round)).size} right edges for their actions (${rights.map(Math.round).join(", ")})`);
  }
  if (m.helpBesideAction) fails.push("a notice has its guide mark beside the action, not inside the sentence");
  return fails;
}

/** In the page: what stands where. Null on any screen without the two column detail. */
export const inPage = `() => {
  const deep = (root, sel) => {
    const hit = root.querySelector(sel);
    if (hit) return hit;
    for (const el of root.querySelectorAll("*")) {
      const inner = el.shadowRoot && deep(el.shadowRoot, sel);
      if (inner) return inner;
    }
    return null;
  };
  const view = deep(document, "af-frame-detail");
  const root = view && view.shadowRoot;
  const side = root && root.querySelector(".detail.wide .side");
  if (!side) return null;
  const sections = [...side.querySelectorAll(".sec, .sec-row")];
  if (!sections.length) return null;
  const first = sections[0].getBoundingClientRect();
  const lines = sections.map((el) => {
    const name = (el.querySelector(".section-heading, button") || el.shadowRoot?.querySelector("button") || el).textContent.trim().slice(0, 24);
    if (el.localName === "af-disclosure") {
      const btn = el.shadowRoot.querySelector("button");
      const after = getComputedStyle(btn, "::after");
      const box = btn.getBoundingClientRect();
      // the hairline is the pseudo element when there is one, else the button's own bottom border
      if (after.content === "none") return { name, left: box.left, right: box.right };
      const left = box.left + (parseFloat(after.left) || 0);
      return { name, left, right: left + (parseFloat(after.width) || 0) };
    }
    const r = el.getBoundingClientRect();
    return { name, left: r.left, right: r.right };
  });
  let never = null;
  const empty = side.querySelector("af-empty.never");
  if (empty && empty.shadowRoot) {
    const st = empty.shadowRoot.querySelector(".statement").getBoundingClientRect();
    const head = empty.shadowRoot.querySelector("h2").getBoundingClientRect();
    const btn = empty.querySelector("af-button");
    never = { left: st.left, right: st.right, headLeft: head.left, buttonLeft: btn ? btn.getBoundingClientRect().left : null };
  }
  const notices = [...side.querySelectorAll(".notices af-notice")];
  const noticeActions = notices.map((n) => n.querySelector("af-button")).filter(Boolean).map((b) => ({ right: b.getBoundingClientRect().right }));
  return {
    column: { left: first.left, right: first.right },
    lines,
    never,
    noticeActions,
    helpBesideAction: notices.some((n) => n.querySelector("af-help")),
  };
}`;

/** A clean measurement, and for every rule the change that breaks it (`--prove`). */
export const CLEAN = {
  column: { left: 787, right: 1248 },
  lines: [
    { name: "Diashow", left: 787, right: 1248 },
    { name: "Gerätedaten", left: 787, right: 1248 },
  ],
  never: { left: 787, right: 1248, headLeft: 787, buttonLeft: 787 },
  noticeActions: [{ right: 1248 }, { right: 1248 }],
  helpBesideAction: false,
};
export const BROKEN = {
  "a hairline is wider than the column": { lines: [...CLEAN.lines, { name: "Gerätedaten", left: 771, right: 1264 }] },
  "the never reported statement sticks out": { never: { ...CLEAN.never, left: 775, right: 1260 } },
  "the never reported headline is centred": { never: { ...CLEAN.never, headLeft: 840 } },
  "the never reported button is centred": { never: { ...CLEAN.never, buttonLeft: 960 } },
  "notice actions end on different edges": { noticeActions: [{ right: 1221 }, { right: 1190 }] },
  "a guide mark beside an action": { helpBesideAction: true },
};

export function prove() {
  const problems = [];
  if (checkMeasured(CLEAN).length) problems.push(`clean snapshot fails: ${checkMeasured(CLEAN).join("; ")}`);
  for (const [id, patch] of Object.entries(BROKEN)) {
    if (!checkMeasured({ ...CLEAN, ...patch }).length) problems.push(`broken snapshot passes: ${id}`);
  }
  return problems;
}

export default {
  name: "frame-detail-edges",
  async run(page) {
    if (!page) return [];
    const m = await page.evaluate(`(${inPage})()`);
    return m ? checkMeasured(m) : [];
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes("--prove")) {
  const problems = prove();
  console.log(problems.length ? problems.join("\n") : "frame-detail-edges gate: every rule proved");
  process.exit(problems.length ? 1 : 0);
}
