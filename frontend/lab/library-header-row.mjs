/**
 * Lab journey header-row: the page header is one row. On a desktop the action and the help mark stand on the title's
 * baseline and the row adds no height of its own; on a phone the title is in the toolbar, so a problem fact is the only
 * line and the help mark stands on its last line, not alone in a row above it.
 */

/** What counts as the same line: a layout rounds to a pixel. */
const TOL = 1;

/** The baselines (a zero size probe standing on each text's baseline) and the boxes of the page header's parts. */
const headerLine = (page, view = "af-view-library") =>
  page
    .locator(`${view} af-page-header`)
    .first()
    .evaluate((head) => {
      const baseline = (host) => {
        const probe = document.createElement("span");
        probe.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
        host.append(probe);
        const y = probe.getBoundingClientRect().bottom;
        probe.remove();
        return y;
      };
      const h1 = head.shadowRoot.querySelector("h1");
      const fact = head.shadowRoot.querySelector(".fact");
      const button = head.querySelector("af-button");
      const help = head.querySelector("af-help");
      const bounds = (el) => (el ? el.getBoundingClientRect() : null);
      return {
        factBox: bounds(fact),
        helpBox: bounds(help),
        title: baseline(h1),
        fact: fact ? baseline(fact) : null,
        action: button ? baseline(button.shadowRoot.querySelector(".label")) : null,
        helpBottom: help.getBoundingClientRect().bottom,
        factBottom: fact ? fact.getBoundingClientRect().bottom : null,
        headBottom: head.getBoundingClientRect().bottom,
        headTop: head.getBoundingClientRect().top,
      };
    });

/** The page header is one row: the action and the help mark stand on the title's baseline, and the row adds no height of its own. */
export async function headerRow(j) {
  if (j.narrow) {
    // the title is in the toolbar: a problem fact is the only line, and the help mark stands on its last line, not above it
    await j.open("/frames", { view: "af-view-frames" });
    await j.check("narrow frames: the problem fact is shown", async () => (await headerLine(j.page, "af-view-frames")).factBox !== null, true);
    await j.check(
      "narrow frames: the help mark stands on the baseline of the fact's last line, in the fact's row",
      async () => {
        const { fact, factBox: f, helpBox: h } = await headerLine(j.page, "af-view-frames");
        return f !== null && Math.abs(h.bottom - fact) <= TOL && h.top >= f.top;
      },
      true,
    );
    await j.check(
      "narrow frames: the help mark adds no row above the fact",
      async () => {
        const { factBox: f, helpBox: h, headTop, headBottom } = await headerLine(j.page, "af-view-frames");
        return f !== null && headBottom - headTop <= Math.max(f.height, h.height) + TOL;
      },
      true,
    );
    await j.shot("frames");
    return;
  }
  for (const [what, path] of [
    ["library", "/library"],
    ["album", "/library/album/album-natur"],
  ]) {
    await j.open(path);
    await j.check(
      `${what}: the action stands on the title's baseline`,
      async () => {
        const m = await headerLine(j.page);
        return m.action !== null && Math.abs(m.action - m.title) <= TOL;
      },
      true,
    );
    await j.check(
      `${what}: the help mark stands on the title's baseline`,
      async () => {
        const m = await headerLine(j.page);
        return Math.abs(m.helpBottom - m.title) <= TOL;
      },
      true,
    );
    await j.check(
      `${what}: the action does not push the count line down`,
      async () => {
        const m = await headerLine(j.page);
        return m.factBottom !== null && Math.abs(m.headBottom - m.factBottom) <= TOL;
      },
      true,
    );
    await j.shot(what);
  }
}
