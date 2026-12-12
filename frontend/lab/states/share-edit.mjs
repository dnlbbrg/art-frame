// The request share under the budget instrument in Einstellungen. The admin edits it in place,
// a non-admin reads the sentence only. Run with `npm run lab -- --state-file share-edit`. An act that finds nothing
// throws, so a state that never opened is never a green shot.

const field = (page) => page.locator("af-budget-share af-field input").first();

/** Scrolls the share block to the middle of the screen. */
const show = async (page) => {
  await page.waitForTimeout(900);
  const found = await page.evaluate(() => {
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-budget-share") return el;
        const inner = el.shadowRoot && walk(el.shadowRoot);
        if (inner) return inner;
      }
      return null;
    };
    const share = walk(document);
    share?.scrollIntoView({ block: "center" });
    return !!share;
  });
  if (!found) throw new Error("share-edit: no af-budget-share on the page");
  await page.waitForTimeout(300);
};

/** Types `text` into the share field; `enter` commits it. */
const typeShare =
  (text, enter = false) =>
  async (page) => {
    await show(page);
    const input = field(page);
    await input.click({ timeout: 5000 });
    await input.fill(text);
    if (enter) await input.press("Enter");
    else await input.focus();
    await page.waitForTimeout(400);
    await show(page);
    if (!enter) await input.focus();
  };

export default [
  { name: "share-admin", fixture: "default", route: "settings", act: show },
  { name: "share-nonadmin", fixture: "nonadmin", route: "settings", act: show },
  { name: "share-editing", fixture: "default", route: "settings", act: typeShare("250") },
  { name: "share-saved", fixture: "default", route: "settings", act: typeShare("2000", true) },
  { name: "share-error", fixture: "default", route: "settings", act: typeShare("12000", true) },
  { name: "share-en", fixture: "default", route: "settings", lang: "en", act: show },
];
