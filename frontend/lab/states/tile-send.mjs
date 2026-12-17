// Lab states of the library tile's send action and its overlay corners: the grid at rest,
// a hovered tile (protected, on a frame, cropped where possible), a tile with keyboard focus on its send action, the
// tile menu, and the send flow with one frame (sent at once, the toast), several frames (the dialog with its frame rows)
// and none (no send action). Every hover and focus state runs the library-grid gate in the page: a finding (two
// overlays sharing a corner, an overlay off its picture) fails the act.
// Run: LAB_BUNDLE=<dir> npm run lab -- --state-file tile-send
import { inPage as gridGate } from "../gates/library-grid.mjs";

/** Runs `fn(grid, arg)` in the page with the library grid; answers what fn answers. */
const inGrid = (page, fn, arg) =>
  page.evaluate(
    async ([source, arg]) => {
      const deep = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deep(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      const grid = deep(document.querySelector("artframe-studio-panel").shadowRoot, (el) => el.localName === "lib-grid");
      if (!grid) return null;
      return new Function("grid", "deep", "arg", `return (${source})(grid, deep, arg)`)(grid, deep, arg);
    },
    [fn.toString(), arg],
  );

/**
 * The key of the tile in the first screen that carries the most overlays: protected and on a frame first, then
 * protected, then any. The first screen only: the lab grows the viewport to the page before the shot, so a tile that
 * needed scrolling would leave the pointer over another one.
 */
const pickTile = (grid) => {
  const onScreen = (key) => {
    const r = grid.shadowRoot.querySelector(`.cell[data-key="${CSS.escape(key)}"] .pic`)?.getBoundingClientRect();
    return !!r && r.top >= 0 && r.bottom <= innerHeight - 80;
  };
  const images = grid.items.filter((i) => i.kind === "image" && onScreen(i.key));
  const best = images.find((i) => i.image.protected && grid.chips.has(i.image.id)) ?? images.find((i) => i.image.protected) ?? images[0];
  return best?.key ?? null;
};

/** Moves the real mouse onto the chosen tile; answers its key. */
async function hoverTile(page) {
  await page.waitForTimeout(700);
  const key = await inGrid(page, pickTile);
  if (!key) throw new Error("tile-send: no tile");
  const box = await inGrid(
    page,
    (grid, deep, key) => {
      const cell = grid.shadowRoot.querySelector(`.cell[data-key="${CSS.escape(key)}"] .pic`);
      const r = cell?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    },
    key,
  );
  if (!box) throw new Error("tile-send: tile not rendered");
  await page.mouse.move(box.x, box.y);
  await page.waitForTimeout(400);
  return key;
}

async function gate(page, name) {
  const found = await page.evaluate(`(${gridGate})()`);
  if (found.length) throw new Error(`tile-send ${name}: ${found.join("; ")}`);
}

/** Clicks a control of the hovered tile by selector. */
async function clickInTile(page, key, selector) {
  const ok = await inGrid(
    page,
    (grid, deep, [key, selector]) => {
      const el = grid.shadowRoot.querySelector(`.cell[data-key="${CSS.escape(key)}"] ${selector}`);
      if (!el) return false;
      el.click();
      return true;
    },
    [key, selector],
  );
  if (!ok) throw new Error(`tile-send: ${selector} not found`);
  await page.waitForTimeout(800);
}

const hover = (name) => async (page) => {
  await hoverTile(page);
  await gate(page, name);
};

/** Keyboard: the roving tab stop on the chosen tile, then Tab onto its send action (or its menu). */
const focus = (name) => async (page) => {
  await page.waitForTimeout(700);
  const key = await inGrid(page, pickTile);
  await inGrid(page, (grid, deep, key) => grid.focusKeyed(key), key);
  await page.waitForTimeout(300);
  await page.keyboard.press("Tab");
  await page.waitForTimeout(400);
  await gate(page, name);
};

const menu = (name) => async (page) => {
  const key = await hoverTile(page);
  await gate(page, name);
  await clickInTile(page, key, ".actions af-menu.end af-icon-button");
};

/** The send action: the step the tile shows (whole words, "Senden" or the icon), else the menu's first item. */
const send = () => async (page) => {
  const key = await hoverTile(page);
  const step = await inGrid(
    page,
    (grid, deep, key) => {
      const steps = [".actions af-button.send", ".actions .send-mid af-button", ".actions .send-short"];
      return (
        steps.find((sel) => {
          const el = grid.shadowRoot.querySelector(`.cell[data-key="${CSS.escape(key)}"] ${sel}`);
          return !!el && el.getBoundingClientRect().width > 0;
        }) ?? null
      );
    },
    key,
  );
  if (step) {
    await clickInTile(page, key, step);
    return;
  }
  await clickInTile(page, key, ".actions af-menu.end af-icon-button");
  const ok = await inGrid(
    page,
    (grid, deep, key) => {
      const menu = grid.shadowRoot.querySelector(`.cell[data-key="${CSS.escape(key)}"] af-menu.end`);
      const item = menu?.shadowRoot?.querySelector('[role="menuitem"]');
      item?.click();
      return !!item;
    },
    key,
  );
  if (!ok) throw new Error("tile-send: no send item in the menu");
  await page.waitForTimeout(800);
};

/** Several frames: the dialog opens and lists every frame as a row with its fit word, ready to tick. */
const sendSeveral = () => async (page) => {
  await send()(page);
  await page.waitForTimeout(400);
  const ok = await page.evaluate(() => {
    const deep = (root, test) => {
      for (const el of root.querySelectorAll("*")) {
        if (test(el)) return el;
        const inner = el.shadowRoot && deep(el.shadowRoot, test);
        if (inner) return inner;
      }
      return null;
    };
    const dialog = deep(document.querySelector("artframe-studio-panel").shadowRoot, (el) => el.localName === "lib-send");
    return !!dialog && dialog.shadowRoot.querySelectorAll(".list af-list-item").length > 1;
  });
  if (!ok) throw new Error("tile-send send-several: the dialog lists no frames to pick");
  await page.waitForTimeout(700);
};

export default [
  { name: "several-idle", fixture: "libMixed", route: "library" },
  { name: "several-hover", fixture: "libMixed", route: "library", act: hover("several-hover") },
  { name: "several-focus", fixture: "libMixed", route: "library", act: focus("several-focus") },
  { name: "several-menu", fixture: "libMixed", route: "library", act: menu("several-menu") },
  { name: "several-send", fixture: "libMixed", route: "library", act: sendSeveral() },
  { name: "one-hover", fixture: "tileSendOne", route: "library", act: hover("one-hover") },
  { name: "one-menu", fixture: "tileSendOne", route: "library", act: menu("one-menu") },
  { name: "one-send", fixture: "tileSendOne", route: "library", act: send() },
  { name: "none-hover", fixture: "tileSendNone", route: "library", act: hover("none-hover") },
  { name: "none-menu", fixture: "tileSendNone", route: "library", act: menu("none-menu") },
];
