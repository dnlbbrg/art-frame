// Inputs: the text action of the frame page's slideshow section, menus without
// hover, the picture title rename, the editor's number fields and the "Zoomstufen" tooltip) and one state per field of
// the panel, each at rest and with the mouse on it. Run with `npm run lab -- --state-file inputs`. The hover, fields
// and tooltips gates measure every state; an act that finds nothing throws.

/**
 * The centre of the first visible element in the panel (shadow roots included) that matches `selector` and, when
 * given, whose text or label matches `text` (a RegExp source). Null when there is none.
 */
const centre = (page, selector, text = "") =>
  page.evaluate(
    ([sel, src]) => {
      const re = src ? new RegExp(src) : null;
      const out = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel)) out.push(el);
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      const hit = out.find((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return false;
        const name = `${el.getAttribute("label") ?? ""} ${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("accessible-name") ?? ""} ${el.textContent ?? ""}`;
        return !re || re.test(name.replace(/\s+/g, " "));
      });
      if (!hit) return null;
      hit.scrollIntoView({ block: "center", inline: "nearest" });
      const r = hit.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    },
    [selector, text],
  );

const need = async (page, selector, text) => {
  const at = await centre(page, selector, text);
  if (!at) throw new Error(`inputs: nothing matches ${selector} ${text ?? ""}`);
  return at;
};
const hover = (selector, text) => async (page) => {
  await page.waitForTimeout(900);
  const [x, y] = await need(page, selector, text);
  await page.mouse.move(x, y);
  await page.waitForTimeout(400);
};
const click = async (page, selector, text) => {
  const [x, y] = await need(page, selector, text);
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
};
const wideOnly = (act) => async (page, vp) => {
  if (vp.width >= 600) await act(page, vp);
};
const seq =
  (...acts) =>
  async (page, vp) => {
    for (const a of acts) await a(page, vp);
  };
const studioTool = (text) => async (page) => {
  await page.waitForTimeout(1800);
  await click(page, "a, button, [role=tab], af-tool-item", `^\\s*${text}`);
  await page.waitForTimeout(500);
};
const STUDIO = "library/image/img-0001/studio";

export default [
  // 1. the text action of the slideshow section (Flur's set up or change link)
  { name: "frame-next", fixture: "default", route: "frames/AA0000000002" },
  { name: "frame-next-hover", fixture: "default", route: "frames/AA0000000002", act: wideOnly(hover("af-button.more-link", "Diashow einrichten|Ändern")) },
  // 2. menus: the frame's Mehr menu and a tile's menu, the mouse on an item
  {
    name: "frame-menu-hover",
    fixture: "default",
    route: "frames/AA0000000001",
    act: seq(async (p) => {
      await p.waitForTimeout(900);
      await click(p, "af-menu af-icon-button, af-menu af-button", "^\\s*Mehr");
    }, hover('[role="menuitem"]')),
  },
  {
    name: "library-sort-hover",
    fixture: "default",
    route: "library",
    act: seq(async (p) => {
      await p.waitForTimeout(900);
      await click(p, 'af-menu[label="Sortieren"] [slot=trigger]');
    }, hover('[role="menuitemradio"]:not([aria-checked="true"])')),
  },
  // 3. the picture title, renamed in place
  { name: "viewer-title", fixture: "default", route: "library/image/img-0001", act: async (p, vp) => vp.width < 600 && (await p.waitForTimeout(900), await click(p, "lib-viewer .grabber, .grabber")) },
  { name: "viewer-title-hover", fixture: "default", route: "library/image/img-0001", act: wideOnly(hover("af-field.title, af-button.title")) },
  {
    name: "viewer-title-edit",
    fixture: "default",
    route: "library/image/img-0001",
    act: async (p, vp) => {
      await p.waitForTimeout(900);
      if (vp.width < 600) await click(p, "lib-viewer .grabber, .grabber");
      await click(p, "af-field.title, af-button.title");
    },
  },
  // 4. the editor's number fields: Begradigen, Perspektive, Zoom with its menu and its tooltip
  { name: "studio-straighten", fixture: "default", route: STUDIO, act: studioTool("Zuschnitt") },
  { name: "studio-straighten-hover", fixture: "default", route: STUDIO, act: seq(studioTool("Zuschnitt"), wideOnly(hover("#cVal"))) },
  {
    name: "studio-persp-hover",
    fixture: "default",
    route: STUDIO,
    act: seq(studioTool("Zuschnitt"), async (p) => click(p, "af-tool-item, button, [role=tab]", "^\\s*Perspektive"), wideOnly(hover("#cVal"))),
  },
  {
    name: "studio-zoom-tip",
    fixture: "default",
    route: STUDIO,
    act: seq(
      studioTool("Zuschnitt"),
      async (p) => click(p, "af-tool-item, button, [role=tab]", "^\\s*Zoom"),
      wideOnly(async (p) => {
        await hover("#zoomFig")(p);
        await p.waitForTimeout(900);
      }),
    ),
  },
  {
    name: "studio-zoom-menu",
    fixture: "default",
    route: STUDIO,
    act: seq(
      studioTool("Zuschnitt"),
      async (p) => click(p, "af-tool-item, button, [role=tab]", "^\\s*Zoom"),
      async (p) => click(p, "button.menu"),
    ),
  },
  // 5. fields of the panel: search, the wall width, a schedule's interval, a dialog, settings
  { name: "library-search-hover", fixture: "default", route: "library", act: wideOnly(hover('af-field[variant="search"]')) },
  { name: "schedule-new", fixture: "default", route: "schedules/new" },
  {
    name: "schedule-new-hover",
    fixture: "default",
    route: "schedules/new",
    act: wideOnly(
      seq(async (p) => {
        // the interval field shows once "Andere" is chosen
        await p.waitForTimeout(900);
        await click(p, 'af-list-item[data-key="custom"]');
      }, hover("af-field.interval")),
    ),
  },
  { name: "settings", fixture: "default", route: "settings" },
  {
    name: "frame-settings",
    fixture: "default",
    route: "frames/AA0000000001",
    act: async (p) => {
      await p.waitForTimeout(900);
      await click(p, "af-menu af-icon-button, af-menu af-button", "^\\s*Mehr");
      await click(p, '[role="menuitem"]', "einstellungen");
      await p.waitForTimeout(600);
    },
  },
];
