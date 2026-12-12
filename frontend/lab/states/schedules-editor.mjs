// Lab states of the schedule editor's battery block and room grouped targets (`npm run lab -- --state-file schedules-editor`).
// An act that finds no block throws, so a state that never showed the block is never a green shot.
const reveal = (selector) => async (page) => {
  await page.waitForTimeout(900);
  const found = await page.evaluate((sel) => {
    const deep = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-schedule-editor") return el;
        const inner = el.shadowRoot && deep(el.shadowRoot);
        if (inner) return inner;
      }
      return null;
    };
    const target = deep(document.querySelector("artframe-studio-panel").shadowRoot)?.shadowRoot.querySelector(sel);
    target?.scrollIntoView({ block: "center" });
    return Boolean(target);
  }, selector);
  if (!found) throw new Error(`editor state: ${selector} not found`);
  await page.waitForTimeout(300);
};

export default [
  { name: "editor-battery", fixture: "battery", route: "schedules/new?frame=AA0000000001", act: reveal(".battery") },
  { name: "editor-battery-bounds", fixture: "battery", route: "schedules/new?frame=AA0000000002", act: reveal(".battery") },
  { name: "editor-rooms", fixture: "housetidy", route: "schedules/new", act: reveal(".picks .group.room") },
  { name: "editor-battery-en", fixture: "battery", route: "schedules/new?frame=AA0000000001", lang: "en", act: reveal(".battery") },
];
