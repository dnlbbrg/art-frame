/**
 * Gate "tooltips" (the tooltip "Zoomstufen" once lay over the ruler figures of the zoom it explains).
 * Design system 4.12: a tooltip never covers the control it explains or that control's labels.
 *
 * In a rendered lab state it hovers every tooltip trigger with the real mouse (af-tooltip, and the editor's
 * [data-tip] controls), waits for the tip and fails when the tip's box intersects
 *
 *   a. the trigger itself, or
 *   b. a label of the trigger: an element it names through aria-controls, aria-labelledby or aria-describedby, or a
 *      <label for> it has.
 *
 * Without a fine pointer there are no tooltips and the gate measures nothing. Without a page it judges the source
 * (checkSource): both tooltip implementations open above their trigger and flip below only when there is no room.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Runs in the page: every tooltip trigger on screen, kept in `globalThis.__afTips`, with a point on it. */
export function findTips(doc) {
  const all = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(doc);
  const vw = doc.defaultView?.innerWidth ?? 0;
  const vh = doc.defaultView?.innerHeight ?? 0;
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.left < 0 || r.top < 0 || r.right > vw || r.bottom > vh) return false;
    for (let n = el; n; n = n.parentNode ?? n.host) {
      if (n.nodeType !== 1) continue;
      if (n.hasAttribute("hidden") || n.getAttribute("aria-hidden") === "true" || n.localName === "af-kit-view") return false;
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
    }
    return true;
  };
  const triggers = [];
  for (const el of all) {
    if (el.localName === "af-tooltip" && el.getAttribute("text") !== "" && (el.text ?? el.getAttribute("text"))) {
      const slot = el.shadowRoot?.querySelector("slot");
      const kid = slot?.assignedElements({ flatten: true })[0] ?? el;
      triggers.push(kid);
    } else if (el.dataset?.tip && el.getRootNode()?.host?.localName === "af-studio") triggers.push(el);
  }
  const seen = new Map();
  globalThis.__afTips = [];
  const out = [];
  for (const el of triggers) {
    if (!shown(el)) continue;
    const host = el.getRootNode()?.host;
    const sig = `${host?.localName ?? ""}|${el.localName}|${el.className}`;
    if ((seen.get(sig) ?? 0) >= 3) continue;
    seen.set(sig, (seen.get(sig) ?? 0) + 1);
    const r = el.getBoundingClientRect();
    out.push({
      i: globalThis.__afTips.length,
      label: (el.getAttribute("aria-label") || el.getAttribute("label") || el.dataset?.tip || el.textContent || el.localName).replace(/\s+/g, " ").trim().slice(0, 40),
      point: [r.left + r.width / 2, r.top + r.height / 2],
    });
    globalThis.__afTips.push(el);
  }
  return out;
}

/** Runs in the page: the shown tip of trigger `i` and the boxes it must stay off, or null while no tip shows. */
export function tipBoxes(i) {
  const el = globalThis.__afTips?.[i];
  if (!el) return null;
  const all = [];
  const walk = (root) => {
    for (const n of root.querySelectorAll("*")) {
      all.push(n);
      if (n.shadowRoot) walk(n.shadowRoot);
    }
  };
  walk(document);
  const tip = all.find((n) => (n.matches?.(".tip.on") && n.getRootNode()?.host?.localName === "af-tooltip") || (n.id === "tooltip" && n.classList.contains("on")));
  if (!tip) return null;
  const box = (n) => {
    const r = n.getBoundingClientRect();
    return [r.left, r.top, r.right, r.bottom];
  };
  const root = el.getRootNode();
  const host = root.host;
  const byId = (id) => root.getElementById?.(id) ?? root.querySelector?.(`#${CSS.escape(id)}`) ?? null;
  const labels = [];
  for (const owner of [el, host].filter(Boolean)) {
    for (const a of ["aria-controls", "aria-labelledby", "aria-describedby"]) {
      for (const id of (owner.getAttribute(a) ?? "").split(/\s+/).filter(Boolean)) {
        const n = byId(id) ?? owner.getRootNode().getElementById?.(id);
        if (n && n.getBoundingClientRect().width > 0) labels.push({ what: `${a} #${id}`, box: box(n) });
      }
    }
    if (owner.id) for (const l of owner.getRootNode().querySelectorAll?.(`label[for="${CSS.escape(owner.id)}"]`) ?? []) labels.push({ what: "its label", box: box(l) });
  }
  return { tip: box(tip), trigger: box(el), labels };
}

/** The findings for one shown tip (pure, exported for the unit test). Boxes are [left, top, right, bottom]. */
export function overlaps(name, found) {
  if (!found) return [];
  const cut = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
  const fails = [];
  if (cut(found.tip, found.trigger)) fails.push(`tooltip of "${name}" covers its trigger`);
  for (const l of found.labels) if (cut(found.tip, l.box)) fails.push(`tooltip of "${name}" covers ${l.what}`);
  return fails;
}

const fn = (f, ...args) => `(${f.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`;

/** Drives the page: hovers every trigger and measures its tip. */
export async function tipRun(page) {
  const fine = await page.evaluate(`matchMedia("(hover: hover) and (pointer: fine)").matches`);
  if (!fine) return { fails: [], measured: 0 };
  const tips = await page.evaluate(`(${findTips.toString()})(document)`);
  const fails = [];
  let measured = 0;
  for (const t of tips) {
    await page.mouse.move(t.point[0], t.point[1]);
    let found = null;
    for (let k = 0; k < 18 && !found; k++) {
      await page.waitForTimeout(50);
      found = await page.evaluate(fn(tipBoxes, t.i));
    }
    if (!found) continue;
    measured += 1;
    fails.push(...overlaps(t.label, found));
  }
  await page.mouse.move(1, 1);
  return { fails, measured };
}

export const tipFailures = async (page) => (await tipRun(page)).fails;

const srcDir = (ctx) => ctx?.srcDir ?? new URL("../../src", import.meta.url).pathname;

/** The contract in the source (exported for the unit test). */
export function checkSource(ctx) {
  const fails = [];
  const tip = readFileSync(join(srcDir(ctx), "components/af-tooltip.ts"), "utf8");
  if (!/placement: "top"/.test(tip)) fails.push("af-tooltip: the tip does not open above its trigger");
  const ui = readFileSync(join(srcDir(ctx), "editor/controls.ts"), "utf8");
  const show = /\n {2}showTip\([\s\S]*?\n {2}\}/.exec(ui)?.[0] ?? "";
  if (!/sides: \[number, number\]\[\] = \[\s*\[cx, r\.top - h - 8\]/.test(show)) fails.push("editor tooltip: the tip does not open above its trigger");
  if (!/this\.occupied\(t\)/.test(show) || !/cover\(p\) === 0/.test(show)) fails.push("editor tooltip: the tip does not keep off the controls beside its trigger");
  return fails;
}

export default {
  name: "tooltips",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page?.mouse) return fails;
    return fails.concat(await tipFailures(page));
  },
};
