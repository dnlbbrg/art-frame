import { readFileSync } from "node:fs";

/**
 * The parts of lab/live-ha.mjs that need no browser: login parsing, redaction, the layout checks and
 * the report. Pure functions, covered by test/live-ha-core.test.ts.
 */

/** Requests that are allowed to fail on the dev HA (it has no app connection, so the album call fails). */
export const ALLOWED_FAILED_REQUESTS = ["frame/album"];

const TOLERANCE = 1;
const MASK = "[redacted]";

/** Parse the `key=value` login file. Returns { url, user, password, token? }; throws when a required key is missing. */
export function readLogin(path) {
  const login = Object.fromEntries(
    readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => line.includes("="))
      .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]),
  );
  for (const key of ["url", "user", "password"]) {
    if (!login[key]) throw new Error(`login file lacks "${key}"`);
  }
  return login;
}

/** Shortest value treated as a secret: masking 1 to 3 characters would shred ordinary text and hide nothing useful. */
const MIN_SECRET_LENGTH = 4;
/** Longest text or url kept per record; applied after redaction so a secret can never be cut in half. */
const MAX_TEXT = 300;

/**
 * Every secret of the login, longest first so a longer secret is masked whole. Forms: as written, URL
 * encoded (%20), form encoded ('+' for space) and the base64 of "user:password" (basic auth header).
 * Values shorter than MIN_SECRET_LENGTH are ignored.
 */
function secrets(login) {
  const found = new Set();
  for (const key of ["user", "password", "token"]) {
    const value = login?.[key];
    if (!value || value.length < MIN_SECRET_LENGTH) continue;
    found.add(value);
    found.add(encodeURIComponent(value));
    found.add(encodeURIComponent(value).replace(/%20/g, "+"));
  }
  if (login?.user && login?.password) found.add(Buffer.from(`${login.user}:${login.password}`).toString("base64"));
  return [...found].sort((a, b) => b.length - a.length);
}

/** Mask every secret of the login in `text`. Everything the script prints or writes goes through here. */
export function redact(text, login) {
  let out = String(text ?? "");
  for (const secret of secrets(login)) out = out.split(secret).join(MASK);
  return out;
}

/**
 * Rects { name, left, right } that reach past the viewport width. The caller passes the document
 * (name "document", right = scrollWidth) and the visible elements that no scrolling ancestor clips.
 */
export function findOverflow(rects, viewport) {
  return rects.filter((r) => r.right > viewport.width + TOLERANCE || r.left < -TOLERANCE);
}

/**
 * Text elements whose content is larger than their box ({ name, scrollWidth, clientWidth, scrollHeight,
 * clientHeight }). shortcut: an element that clips on purpose with an ellipsis is skipped by the browser
 * side collector, not here; move that rule here when a second tool needs it. A box that is visually hidden
 * on purpose (the sr-only pattern: a clip or clip-path cut, or a box of 1 px or less) is not clipped text.
 */
export function isVisuallyHidden(b) {
  // Only the sr-only cuts count: a clip rect of 0 or 1 px, or an inset of 50% or more. A decorative
  // clip-path (circle, polygon, inset(0 round 8px)) on a visible element must still report real clipping.
  const rectCut = /^rect\(\s*[01](px)?[,\s]+[01](px)?[,\s]+[01](px)?[,\s]+[01](px)?\s*\)$/.test(b.clip ?? "");
  const insetCut = /^inset\(\s*(50|[6-9]\d|100)%/.test(b.clipPath ?? "");
  return rectCut || insetCut || (b.width <= 1 && b.height <= 1);
}

export function findClipped(boxes) {
  return boxes.filter((b) => !isVisuallyHidden(b) && (b.scrollWidth > b.clientWidth + TOLERANCE || b.scrollHeight > b.clientHeight + TOLERANCE));
}

function allowedRequest(url) {
  return ALLOWED_FAILED_REQUESTS.some((part) => url.includes(part));
}

/**
 * Sort raw records into a report. Record kinds:
 *   console  { text, ours }  an error message; only `ours` (from our bundle) counts
 *   request  { url, status } a failed request; the allow list is kept apart
 *   overflow, clipped, outside  { view, name, ... } a layout finding
 *   check    { view, name, detail } a failed behaviour check (the library nav and reload)
 * Every string is redacted with `login`.
 */
export function buildReport(records, login) {
  const report = { console: [], requests: [], overflow: [], clipped: [], outside: [], checks: [], ignored: [] };
  for (const record of records) {
    if (record.kind === "console") (record.ours ? report.console : report.ignored).push(record);
    else if (record.kind === "request") (allowedRequest(record.url) ? report.ignored : report.requests).push(record);
    else if (["overflow", "clipped", "outside"].includes(record.kind)) report[record.kind].push(record);
    else if (record.kind === "check") report.checks.push(record);
    else throw new Error(`unknown record kind "${record.kind}"`);
  }
  const redacted = redactDeep(report, login);
  for (const list of Object.values(redacted)) {
    for (const record of list) {
      for (const key of ["text", "url"]) if (typeof record[key] === "string") record[key] = record[key].slice(0, MAX_TEXT);
    }
  }
  return redacted;
}

/** Redact every string inside a value, keys included. */
function redactDeep(value, login) {
  if (typeof value === "string") return redact(value, login);
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, login));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [redact(k, login), redactDeep(v, login)]));
  return value;
}

/** 1 on any error from our code, failed request outside the allow list, overflow, clipped or outside element, or failed check. */
export function exitCode(report) {
  return report.console.length + report.requests.length + report.overflow.length + report.clipped.length + report.outside.length + report.checks.length > 0 ? 1 : 0;
}
