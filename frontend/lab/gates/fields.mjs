/**
 * Gate "fields" (text inputs need clean spacing and padding, applied globally). The field contract of the design system:
 *
 *   a. every text input, text area and editable text on screen is the input of an af-field: no raw field anywhere;
 *   b. its box takes the field tokens: height --af-field-h (--af-value-h for a value field), side padding
 *      --af-field-pad-x (--af-field-pad-tight beside stepper buttons, --af-field-pad-inline in place, 0 for search),
 *      a --af-line-w border, radius --af-radius-sm, and the input draws no outline of its own;
 *      a number field shows tabular figures;
 *   c. an in-place field (variant inline or value) keeps its text exactly where it is between rest, hover and focus:
 *      the input's content box and the box do not move or change size by more than 0.5 px (inlineShift).
 *
 * Without a page it judges the source (checkSource): no raw <input> for text, <textarea> or contenteditable outside
 * af-fields.ts, and the field styles read the tokens. serve-and-shoot.mjs, library-states.mjs and dialogs.mjs run
 * `collectFields` and `inlineShift` on every state they shoot.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { cssRules } from "../gate-dom.mjs";

/**
 * Runs in the page (or a test DOM): a and b as strings, plus how many fields were measured. Self-contained, the lab
 * passes its source to the browser.
 */
export function collectFields(doc) {
  const NOT_TEXT = new Set(["hidden", "file", "checkbox", "radio", "range", "button", "submit", "reset", "color", "image"]);
  const TOL = 0.5;
  const all = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(doc);
  const up = (n) => n.parentNode ?? n.host ?? null;
  const shown = (el) => {
    for (let n = el; n; n = up(n)) {
      if (n.nodeType !== 1) continue;
      if (n.hasAttribute("hidden") || n.localName === "af-kit-view") return false;
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const editable = all.filter((el) => {
    if (el.localName === "input") return !NOT_TEXT.has((el.getAttribute("type") ?? "text").toLowerCase());
    if (el.localName === "textarea") return true;
    const ce = el.getAttribute("contenteditable");
    return ce !== null && ce !== "false";
  });
  const out = { fails: [], measured: 0 };
  const px = (v) => Math.round(parseFloat(v) * 10) / 10;
  for (const el of editable) {
    if (!shown(el)) continue;
    const host = el.getRootNode()?.host ?? null;
    const what = el.localName === "input" ? `<input type=${el.getAttribute("type") ?? "text"}>` : el.localName === "textarea" ? "<textarea>" : `contenteditable <${el.localName}>`;
    if (!host || host.localName !== "af-field") {
      const owner = host ? host.localName : "the page";
      out.fails.push(`${owner}: a raw ${what} outside af-field`);
      continue;
    }
    out.measured += 1;
    const name = `af-field${host.className ? "." + String(host.className).split(/\s+/)[0] : ""} "${host.getAttribute("label") || host.getAttribute("accessible-name") || host.accessibleName || host.label || ""}"`;
    const box = host.shadowRoot.querySelector(".box");
    if (!box) {
      out.fails.push(`${name}: no .box`);
      continue;
    }
    const variant = host.getAttribute("variant") ?? "field";
    const stepper = host.hasAttribute("stepper");
    const probe = doc.createElement("div");
    probe.style.cssText =
      "position:absolute;visibility:hidden;width:var(--af-field-pad-x);height:var(--af-field-h);min-width:var(--af-field-pad-tight);min-height:var(--af-value-h);padding-left:var(--af-field-pad-inline);border-left:var(--af-line-w) solid;border-top-left-radius:var(--af-radius-sm)";
    host.shadowRoot.appendChild(probe);
    const p = getComputedStyle(probe);
    const tok = { padX: p.width, h: p.height, tight: p.minWidth, valueH: p.minHeight, inline: p.paddingLeft, line: p.borderLeftWidth, radius: p.borderTopLeftRadius };
    probe.remove();
    const cs = getComputedStyle(box);
    const want = (what2, got, exp) => {
      if (Math.abs(px(got) - px(exp)) > TOL) out.fails.push(`${name}: ${what2} is ${px(got)} px, the token says ${px(exp)} px`);
    };
    const padTok = variant === "search" ? "0px" : variant === "inline" ? tok.inline : stepper ? tok.tight : tok.padX;
    want("padding-left", cs.paddingLeft, padTok);
    want("padding-right", cs.paddingRight, padTok);
    if (variant !== "inline") want("height", box.getBoundingClientRect().height, variant === "value" ? tok.valueH : tok.h);
    if (variant === "search") want("bottom border", cs.borderBottomWidth, tok.line);
    else {
      for (const side of ["Top", "Right", "Bottom", "Left"]) want(`${side.toLowerCase()} border`, cs[`border${side}Width`], tok.line);
      want("radius", cs.borderTopLeftRadius, tok.radius);
    }
    const ics = getComputedStyle(el);
    if (ics.outlineStyle !== "none" && parseFloat(ics.outlineWidth) > 0) out.fails.push(`${name}: the input draws an outline of its own`);
    const numeric = el.getAttribute("inputmode") === "decimal" || el.getAttribute("type") === "number";
    if (numeric && !/tabular-nums/.test(ics.fontVariantNumeric)) out.fails.push(`${name}: a number field without tabular figures`);
  }
  return out;
}

/** Runs in the page: the in-place fields on screen, kept in `globalThis.__afInline`, with a point on each. */
export function findInline(doc) {
  const all = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(doc);
  globalThis.__afInline = all.filter(
    (el) => el.localName === "af-field" && /^(inline|value)$/.test(el.getAttribute("variant") ?? "") && !el.closest?.("af-kit-view") && el.getBoundingClientRect().width > 0,
  );
  return globalThis.__afInline.map((el, i) => {
    const r = el.shadowRoot.querySelector(".box").getBoundingClientRect();
    return { i, name: el.getAttribute("accessible-name") || el.accessibleName || el.className || "af-field", point: [r.left + Math.min(8, r.width / 4), r.top + r.height / 2] };
  });
}

/** Runs in the page: where the text of in-place field `i` sits (its input's content box) and its box. */
export function textBox(i, focus) {
  const host = globalThis.__afInline?.[i];
  const input = host?.shadowRoot?.querySelector("input");
  if (!input) return null;
  if (focus === true) input.focus({ preventScroll: true });
  for (const a of host.shadowRoot.querySelector(".box").getAnimations?.({ subtree: true }) ?? []) {
    try {
      a.finish();
    } catch {
      /* not a transition */
    }
  }
  const r = input.getBoundingClientRect();
  const cs = getComputedStyle(input);
  const b = host.shadowRoot.querySelector(".box").getBoundingClientRect();
  const out = {
    x: r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
    y: r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop),
    w: r.width,
    h: r.height,
    font: cs.font,
    box: [b.left, b.top, b.width, b.height],
    outline: cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0,
  };
  if (focus === false) input.blur();
  return out;
}

/** Compares the text place of one field in two states (pure, exported for the unit test). */
export function shiftOf(name, from, to, state) {
  const TOL = 0.5;
  const fails = [];
  if (!from || !to) return fails;
  const d = (a, b) => Math.round(Math.abs(a - b) * 10) / 10;
  if (d(from.x, to.x) > TOL || d(from.y, to.y) > TOL) fails.push(`${name}: the text moves by ${d(from.x, to.x)} px across and ${d(from.y, to.y)} px down on ${state}`);
  if (from.box.some((v, k) => d(v, to.box[k]) > TOL)) fails.push(`${name}: the box changes on ${state} (${from.box.map(Math.round).join(" ")} to ${to.box.map(Math.round).join(" ")})`);
  if (from.font !== to.font) fails.push(`${name}: the font changes on ${state}`);
  if (to.outline) fails.push(`${name}: the input draws a browser outline on ${state}`);
  return fails;
}

const fn = (f, ...args) => `(${f.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})`;

/** Drives the page: c for every in-place field (rest, hover, focus). */
export async function inlineShift(page) {
  const fields = await page.evaluate(`(${findInline.toString()})(document)`);
  const fails = [];
  for (const f of fields) {
    await page.mouse.move(1, 1);
    const rest = await page.evaluate(fn(textBox, f.i, null));
    await page.mouse.move(f.point[0], f.point[1]);
    const hover = await page.evaluate(fn(textBox, f.i, null));
    const focus = await page.evaluate(fn(textBox, f.i, true));
    await page.evaluate(fn(textBox, f.i, false));
    fails.push(...shiftOf(f.name, rest, hover, "hover"), ...shiftOf(f.name, rest, focus, "focus"));
  }
  return { fails, measured: fields.length };
}

/** Every finding of a, b and c for one page, for the lab runners. */
export async function fieldFailures(page) {
  const found = await page.evaluate(`(${collectFields.toString()})(document)`);
  return [...found.fails, ...(await inlineShift(page)).fails];
}

const srcDir = (ctx) => ctx?.srcDir ?? new URL("../../src", import.meta.url).pathname;

/** The contract in the source (exported for the unit test). */
export function checkSource(ctx) {
  const root = srcDir(ctx);
  const fails = [];
  const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : /\.ts$/.test(n) ? [join(d, n)] : []));
  for (const file of walk(root)) {
    const rel = file.slice(root.length + 1);
    if (rel === "components/af-fields.ts" || /kit-view/.test(rel)) continue;
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/<input\b[^>]*>|createElement\("input"\)/g)) {
      const type = /type="([^"]+)"/.exec(m[0])?.[1] ?? "text";
      if (!["file", "checkbox", "radio", "range", "hidden"].includes(type)) fails.push(`${rel}: a raw <input type=${type}>, use af-field`);
    }
    if (/<textarea\b|createElement\("textarea"\)/.test(text)) fails.push(`${rel}: a raw <textarea>, use af-field`);
    if (/contenteditable(?!="false")/i.test(text.replace(/\[contenteditable="true"\]|isContentEditable/g, ""))) fails.push(`${rel}: editable text outside af-field`);
  }
  const rules = [...cssRules(join(root, "components/af-field-styles.ts")), ...cssRules(join(root, "components/af-fields.ts"))];
  const body = (sel) => rules.find((r) => r.selector === sel)?.body ?? "";
  if (!/height: var\(--af-field-h\)/.test(body(".box")) || !/padding: 0 var\(--af-field-pad-x\)/.test(body(".box"))) fails.push("af-field: the box does not take --af-field-h and --af-field-pad-x");
  if (!/color: var\(--af-text-3\)/.test(body("input::placeholder"))) fails.push("af-field: the placeholder is not --af-text-3");
  if (!/padding: var\(--af-field-pad-block\) var\(--af-field-pad-inline\)/.test(body(':host([variant="inline"]) .box')))
    fails.push("af-field: the in-place field does not pad with --af-field-pad-block and --af-field-pad-inline");
  if (!/margin: calc\(-1 \* \(var\(--af-field-pad-block\) \+ var\(--af-line-w\)\)\) calc\(-1 \* \(var\(--af-field-pad-inline\) \+ var\(--af-line-w\)\)\)/.test(body(':host([variant="inline"])')))
    fails.push("af-field: the in-place field does not hang by its padding and border, its text leaves the column");
  if (!/width: calc\(var\(--_chars\) \* var\(--af-figure-w\)\)/.test(body(':host([variant="value"]) input')))
    fails.push("af-field: a value field's figure has no fixed width, the box would jump with the value");
  // nothing on hover or focus may move the text of a field: no padding, border width, height or font there
  for (const r of rules) {
    if (!/\.box(:hover|:focus-within)/.test(r.selector)) continue;
    if (/(^|; ?)(padding|height|font|border-width|border: |margin)/.test(r.body)) fails.push(`af-field: "${r.selector}" changes the box geometry, the text would move`);
  }
  return fails;
}

export default {
  name: "fields",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page?.evaluate || !page.mouse) return fails;
    return fails.concat(await fieldFailures(page));
  },
};
