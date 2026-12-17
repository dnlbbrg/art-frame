// The state system for `npm run lab -- --states look`: every control in rest, hover, pressed, focus,
// selected and disabled. Hover, pressed and focus are forced through the DevTools protocol
// (CSS.forcePseudoState). On the kit page the hosts name their part with `data-force-target`; on the
// real routes (library tiles and album rows, settings rows and links, menu items, the dock) the act
// marks the n-th match of a selector inside a host, so one shot shows several states side by side.
const PSEUDO = { hover: ["hover"], pressed: ["hover", "active"], focus: ["focus", "focus-visible", "focus-within"] };

/**
 * Mark parts for forcing. `specs`: { host, sel, picks: { index: state } } finds every `host`
 * element (through shadow roots) and marks the picked matches of `sel` in its shadow root.
 */
async function mark(page, specs) {
  await page.evaluate((specs) => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
    for (const { host, sel, picks } of specs) {
      for (const el of all.filter((e) => e.localName === host)) {
        const parts = [...(el.shadowRoot ?? el).querySelectorAll(sel)];
        for (const [i, state] of Object.entries(picks)) parts[Number(i)]?.setAttribute("data-lab-force", state);
      }
    }
  }, specs);
}

/** Force the pseudo states on every marked node; fails when fewer than `min` nodes were found. */
async function applyForced(page, min) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
  const marked = [];
  const walk = (node) => {
    const attrs = node.attributes ?? [];
    for (let i = 0; i < attrs.length; i += 2) {
      if (attrs[i] === "data-lab-force" || attrs[i] === "data-force") marked.push({ nodeId: node.nodeId, force: attrs[i + 1], host: attrs[i] === "data-force" });
    }
    for (const child of [...(node.children ?? []), ...(node.shadowRoots ?? [])]) walk(child);
  };
  walk(root);
  // The host shares hover and active (for :host(:hover) rules); focus goes to the part only, as real focus does.
  for (const { nodeId, force, host } of marked) {
    const classes = host && force === "focus" ? ["focus-within"] : PSEUDO[force];
    if (classes) await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: classes });
  }
  if (marked.length < min) throw new Error(`only ${marked.length} forced nodes found`);
}

async function forceStates(page) {
  // Mark the shadow parts, and show only the states section so the shot stays readable.
  await page.evaluate(() => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
    const kit = all.find((el) => el.localName === "af-kit-view");
    for (const s of kit.shadowRoot.querySelectorAll("section:not(#states)")) s.style.display = "none";
    for (const host of all.filter((el) => el.dataset?.force)) {
      const part = host.shadowRoot?.querySelector(host.dataset.forceTarget);
      part?.setAttribute("data-lab-force", host.dataset.force);
    }
  });
  await applyForced(page, 20);
}

// The dock: its summary (wide) or bar (narrow) in one state per route below.
const dock = (state) => ({ host: "af-dock", sel: ".summary, .bar", picks: { 0: state } });

// Library: tile 1 hovered with the real mouse (hover is tracked in script), tile 2 pressed, tile 3 focused;
// album rows: "Alle" is current, the next rows hover, pressed and focus.
async function libraryStates(page) {
  await page.locator("lib-grid .cell").first().hover();
  await mark(page, [
    { host: "lib-grid", sel: ".tile", picks: { 1: "pressed", 2: "focus" } },
    { host: "lib-rail", sel: ".row", picks: { 1: "hover", 2: "pressed" } },
    { host: "lib-rail", sel: ".row .main", picks: { 3: "focus" } },
    dock("hover"),
  ]);
  await applyForced(page, 3);
}

// Library while selecting: tiles 1 and 2 selected (meta click), tile 3 focused, tile 4 pressed.
async function librarySelected(page) {
  const tiles = page.locator("lib-grid .tile");
  await tiles.nth(0).click({ modifiers: ["ControlOrMeta"] });
  await tiles.nth(1).click({ modifiers: ["ControlOrMeta"] });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await mark(page, [{ host: "lib-grid", sel: ".tile", picks: { 2: "focus", 3: "pressed" } }, dock("pressed")]);
  await applyForced(page, 1);
}

// Settings: list rows and the links of the About section, hover, pressed and focus.
async function settingsStates(page) {
  await mark(page, [
    { host: "af-view-settings", sel: "a.rowx, button.rowx", picks: { 0: "hover", 1: "pressed", 2: "focus" } },
    { host: "af-view-settings", sel: ".links a, .links button", picks: { 0: "hover", 1: "pressed", 2: "focus" } },
    dock("focus"),
  ]);
  await applyForced(page, 3);
}

// Menu items in the frame's ⋯ menu (popover wide, sheet narrow), and the text link to the schedule.
async function menuStates(page) {
  await page
    .locator("af-frame-detail af-menu af-icon-button")
    .first()
    .evaluate((el) => el.click());
  await page.waitForTimeout(600);
  // the menu focuses its first item on open; drop that so only forced states show
  await page
    .locator("af-frame-detail af-menu .item")
    .first()
    .evaluate((el) => el.blur());
  await mark(page, [
    { host: "af-menu", sel: ".item", picks: { 1: "hover", 2: "pressed", 3: "focus" } },
    { host: "af-frame-detail", sel: ".next a", picks: { 0: "focus" } },
  ]);
  await applyForced(page, 2);
}

// The one-time HA theme hint shows in mock mode only with ?ha=default.
async function withHint(page) {
  await page.goto(`${page.url()}&ha=default`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
}
async function openThemeSheet(page) {
  await withHint(page);
  await page.locator("af-theme-hint button.take").click();
  await page.waitForTimeout(900);
}

export default [
  { name: "kit-states", fixture: "default", route: "kit", act: forceStates },
  { name: "library-states", fixture: "default", route: "library", act: libraryStates },
  { name: "library-selected", fixture: "default", route: "library", act: librarySelected },
  { name: "settings-states", fixture: "default", route: "settings", act: settingsStates },
  { name: "menu-states", fixture: "default", route: "frames/AA0000000003", act: menuStates },
  { name: "theme-hint", fixture: "default", route: "frames", act: withHint },
  { name: "theme-sheet", fixture: "default", route: "frames", act: openThemeSheet },
];
