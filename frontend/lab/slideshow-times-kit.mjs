/**
 * The checking kit of lab/slideshow-times.mjs: the selectors, the day arithmetic, the matchers and `lab()`, which gives
 * a step its page helpers and records every check (with its step and owner) into `results`.
 */
import { join } from "node:path";
import { stateUrl } from "./state-url.mjs";

export const day = (n) => new Date(Date.UTC(2026, 11, 15 + n)).toISOString().slice(0, 10);
export const [FRIDAY, SATURDAY, SUNDAY, EMPTY_FRIDAY] = [day(3), day(4), day(5), day(10)];
export const ED = "af-schedule-editor";
export const CARD = `${ED} af-rule-card`;
export const FIRST = `${CARD}:first-of-type`;
export const WHEN = `${ED} af-schedule-when`;
export const COND = `${ED} af-schedule-conditions`;
export const OFTEN = `${ED} af-schedule-often`;
export const SHOWS = "af-shows-editor";
export const ROW = (id) => `af-view-schedules .row[data-id="${id}"]`;

/** In the page: the words of an element through its shadow trees and slots, white space folded. */
const deepText = (el) => {
  const walk = (n) => {
    if (n.nodeType === 3) return n.data;
    if (n.nodeType !== 1 || ["style", "script"].includes(n.localName)) return "";
    if (n.localName === "slot") return (n.assignedNodes().length ? n.assignedNodes({ flatten: true }) : [...n.childNodes]).map(walk).join(" ");
    return (n.shadowRoot ? [...n.shadowRoot.childNodes, ...[...n.childNodes].filter((c) => c.nodeType === 1 && c.slot)] : [...n.childNodes]).map(walk).join(" ");
  };
  return walk(el).replace(/\s+/g, " ").trim();
};
/** What a check wants: a value (deep equal), a RegExp, `has(...)` all parts in a text, `lacks(part)`, or `atLeast(n)`. */
export const has = (...parts) => ({ has: parts });
export const lacks = (part) => ({ lacks: part });
export const atLeast = (n) => ({ atLeast: n });
const matches = (wanted, v) => {
  if (wanted instanceof RegExp) return wanted.test(String(v));
  if (wanted?.has) return wanted.has.every((p) => String(v).includes(p));
  if (wanted?.lacks) return !String(v).includes(wanted.lacks);
  if (wanted?.atLeast !== undefined) return v >= wanted.atLeast;
  return JSON.stringify(v) === JSON.stringify(wanted);
};
/** In the page: an element shows all of its text (nothing clipped to an ellipsis or a line count). */
export const whole = (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1;
export const wholeAll = (els) => els.map((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1);
/** In the page: the sheet's scrolling body is clipped to its width (no horizontal overflow). */
export const noSideScroll = (sheet) => sheet.shadowRoot.querySelector(".body").scrollWidth <= sheet.shadowRoot.querySelector(".body").clientWidth;

/** In the page: the open sheets (through every shadow root) whose panel is not fully opaque, as their headings. */
const hiddenSheets = () => {
  const sheets = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === "af-sheet" && el.open) sheets.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  return sheets.filter((s) => getComputedStyle(s.shadowRoot.querySelector(".panel")).opacity !== "1").map((s) => s.heading);
};
/** One viewport on one page: checks that record what they found and wait for the state they need, and the steps' helpers. */
export function lab(page, viewport, results, { out, port }) {
  let [step, owner] = [0, ""];
  const at = (selector) => page.locator(selector).first();
  const j = {
    page,
    at,
    narrow: page.viewportSize().width < 600,
    begin: (n, who) => ([step, owner] = [n, who]),
    /** Waits up to 6 s for `read()` to give what is `wanted` and records the last answer. */
    async check(what, wanted, read) {
      let actual;
      for (const end = Date.now() + 6_000; Date.now() < end; await page.waitForTimeout(60)) {
        actual = await Promise.resolve(read()).catch((e) => `error: ${e.message.split("\n")[0]}`);
        if (matches(wanted, actual)) break;
      }
      const pass = matches(wanted, actual);
      results.checks.push({ viewport, step, owner, what, pass, expected: wanted instanceof RegExp ? String(wanted) : wanted, actual });
      console.log(pass ? "ok  " : "FAIL", viewport, `step ${step}`, `(${owner})`, what, pass ? "" : JSON.stringify(actual));
    },
    text: (selector) => () => at(selector).evaluate(deepText),
    /** A check of what `fn` reads from the first element of `selector`, or from all of them. */
    ask: (what, wanted, selector, fn) => j.check(what, wanted, () => at(selector).evaluate(fn)),
    all: (what, wanted, selector, fn) => j.check(what, wanted, () => page.locator(selector).evaluateAll(fn)),
    count: (what, wanted, selector) => j.check(what, wanted, () => page.locator(selector).count()),
    says: (what, selector, ...parts) => j.check(what, has(...parts), j.text(selector)),
    /** The address of the panel, as the panel itself pushes it. */
    path: () => new URL(page.url()).pathname.replace(/^\/lab/, ""),
    /** Waits, checks that every open sheet is on screen at full opacity (never held hidden by an exit), then takes the shot. */
    shot: async (label) => {
      await page.waitForTimeout(500);
      await j.check(`the shot „${label}“ shows every open sheet`, [], () => page.evaluate(hiddenSheets));
      await page.screenshot({ path: join(out, `${label}-${viewport}.png`), timeout: 60_000 });
    },
    async open(route) {
      const url = new URL(stateUrl(port, { fixture: "slideshowTimes", route }));
      url.searchParams.delete("path");
      url.pathname = `/lab/${route}`;
      await page.goto(url.href);
      await at(route.startsWith("schedules/") ? ED : "af-view-frames, af-view-schedules").waitFor({ state: "attached" });
      await page.waitForTimeout(1500);
    },
    /** A tap on the row of a slideshow in the list. */
    async openRow(id) {
      await at(`${ROW(id)} af-list-item.main`).click();
      await at(ED).waitFor({ state: "attached" });
      await page.waitForTimeout(1500);
    },
    scrollTo: async (selector, block = "start") => {
      await at(selector).evaluate((el, b) => el.scrollIntoView({ block: b }), block);
      await page.waitForTimeout(350);
    },
    /** [bodyTop, footerTop] of the editor sheet on screen. */
    sheet: () => at(`${ED} af-sheet`).evaluate((s) => [s.shadowRoot.querySelector(".body").getBoundingClientRect().top, s.querySelector(".footer").getBoundingClientRect().top]),
    card: (i) => page.locator(CARD).nth(i),
    /** The sentence of a rule card, as its group is named. */
    phrase: (i) => page.locator(CARD).nth(i).locator('[role="group"]').first().getAttribute("aria-label"),
    async expandWeekend() {
      if ((await at(CARD).getAttribute("expanded")) === null) await at(`${CARD} af-list-item.head`).click();
      await at(`${FIRST} af-month [data-date="${SUNDAY}"]`).waitFor();
      await page.waitForTimeout(500);
    },
    day: (date) => at(`${CARD} af-month [data-date="${date}"]`),
    /** Types a value into an input and leaves it. */
    async type(input, value) {
      await input.fill(value);
      await input.press("Tab");
      await page.waitForTimeout(500);
    },
    /** What holds the cursor, outermost first, through the shadow roots: "af-field", "input". */
    focused: () =>
      page.evaluate(() => {
        const chain = [];
        for (let el = document.activeElement; el; el = el.shadowRoot?.activeElement) chain.push(`${el.localName}${[...el.classList].map((c) => `.${c}`).join("")}`);
        return chain;
      }),
    saveState: () => at(`${ED} .footer af-button[variant=primary]`).evaluate((b) => [b.hasAttribute("disabled"), b.getAttribute("disabled-reason")]),
  };
  return j;
}
