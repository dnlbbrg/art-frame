/**
 * Gate "wall-labels". Without a page it judges the token pairs; with a page that shows a
 * wall it makes the selected frame's label visible and checks, with real layout, that each shown label lies inside
 * the photo, covers no frame and no other label, and that the label ink holds 4.5:1 on its plate.
 */
import { ratios } from "../gate-dom.mjs";

/** Source and tokens. Exported for the unit test. */
export function checkSource() {
  const fails = [];
  // dark ink on the white paper plate, white ink on the black ink plate (both tones of the wall label)
  for (const [ink, plate] of [
    ["--af-wall-label-paper-text", "--af-wall-label-paper"],
    ["--af-wall-label-paper-text-2", "--af-wall-label-paper"],
    ["--af-wall-label-paper-danger", "--af-wall-label-paper"],
    ["--af-wall-label-ink-text", "--af-wall-label-ink"],
    ["--af-wall-label-ink-text-2", "--af-wall-label-ink"],
    ["--af-wall-label-ink-danger", "--af-wall-label-ink"],
  ]) {
    for (const { theme, ratio } of ratios(ink, plate)) if (ratio < 4.5) fails.push(`${theme}: ${ink} on ${plate} is ${ratio.toFixed(2)}:1, needs 4.5:1`);
  }
  return fails;
}

/** In the page: the placed labels against the photo and the frames. */
export const inPage = `async () => {
  const find = (root, sel) => { const out = []; const walk = (r) => { for (const el of r.querySelectorAll("*")) { if (el.matches(sel)) out.push(el); if (el.shadowRoot) walk(el.shadowRoot); } }; walk(root); return out; };
  const stage = find(document, "af-wall-stage")[0];
  if (!stage) return { skipped: true, issues: [] };
  const slot = stage.shadowRoot.querySelector(".slot");
  if (!slot) return { skipped: true, issues: [] };
  stage.selected = slot.dataset.id;
  await stage.updateComplete;
  await new Promise((r) => setTimeout(r, 400));
  const photo = (stage.shadowRoot.querySelector(".photo") ?? stage.shadowRoot.querySelector(".viewport")).getBoundingClientRect();
  const frames = [...stage.shadowRoot.querySelectorAll(".slot")].map((s) => ({ id: s.dataset.id, r: s.getBoundingClientRect() }));
  const labels = [...stage.shadowRoot.querySelectorAll("af-wall-label.on")].map((l) => ({ id: l.dataset.id, r: l.getBoundingClientRect() }));
  const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const issues = [];
  for (const l of labels) {
    if (l.r.left < photo.left - 1 || l.r.right > photo.right + 1 || l.r.top < photo.top - 1 || l.r.bottom > photo.bottom + 1) issues.push("label of " + l.id + " leaves the photo");
    for (const f of frames) if (hit(l.r, f.r)) issues.push("label of " + l.id + " covers the frame " + f.id);
    for (const o of labels) if (o !== l && o.id > l.id && hit(l.r, o.r)) issues.push("label of " + l.id + " covers the label of " + o.id);
  }
  return { skipped: false, count: labels.length, issues };
}`;

export default {
  name: "wall-labels",
  async run(page) {
    const fails = checkSource();
    if (!page) return fails;
    const r = await page.evaluate(`(${inPage})()`);
    for (const issue of r.issues) fails.push(issue);
    return fails;
  },
};
