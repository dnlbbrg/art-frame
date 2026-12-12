/**
 * Gate "app-connection": the shell shows one banner with the action "Neu anmelden" when the app connection needs a
 * login (fixture appNeedsLogin or appauth), and none in any other fixture. Source: the shell owns no local nav styles
 * (the top navigation is af-segmented-nav inside af-toolbar) and the action opens the integration's reauth flow.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEEP_ALL } from "../gate-dom.mjs";

export const NEEDS_LOGIN = /fixture=(appNeedsLogin|appauth)\b/;

/** The selectors of every rule in the shell's own `css` templates (comments and rule bodies dropped). */
export function shellSelectors(source) {
  const out = [];
  for (const m of source.matchAll(/\bcss`([\s\S]*?)`/g)) {
    const css = m[1].replace(/\/\*[\s\S]*?\*\//g, "");
    for (const r of css.matchAll(/([^{};]+)\{/g)) out.push(r[1].trim());
  }
  return out;
}

/** Source judgement. Exported for a unit test. The reauth action is judged in the page (a click), not by text. */
export function checkSource(ctx) {
  const shell = readFileSync(join(ctx?.srcDir ?? join(dirname(fileURLToPath(import.meta.url)), "../../src"), "app-shell-styles.ts"), "utf8");
  return shellSelectors(shell)
    .filter((sel) => /nav|tab|segment/i.test(sel))
    .map((sel) => `app-shell: local navigation or tab rule "${sel}" remains, af-segmented-nav carries them`);
}

/** In the page: click the banner's action and report the address the shell pushed to the history. */
export const reauthClick = `() => {
  ${DEEP_ALL}
  const banner = deepAll(document).find((el) => el.localName === "af-banner" && el.hasAttribute("open"));
  const action = banner?.querySelector("[slot=action]");
  if (!action) return null;
  const push = history.pushState;
  let target = null;
  history.pushState = (state, title, url) => { target = String(url); };
  try { action.click(); } finally { history.pushState = push; }
  return target;
}`;

/** In the page: the open banners with their action labels, outside the lab's own chrome. */
export const inPage = `() => {
  ${DEEP_ALL}
  return deepAll(document).filter((el) => el.localName === "af-banner" && el.hasAttribute("open")).map((el) => ({
    text: el.getAttribute("text") ?? "",
    action: (el.querySelector("[slot=action]")?.textContent ?? "").trim(),
  }));
}`;

export default {
  name: "app-connection",
  async run(page, ctx) {
    const fails = checkSource(ctx);
    if (!page) return fails;
    const open = await page.evaluate(`(${inPage})()`);
    const reauth = open.filter((b) => b.action === "Neu anmelden" || b.action === "Sign in again");
    if (NEEDS_LOGIN.test(page.url?.() ?? "")) {
      if (open.length !== 1 || reauth.length !== 1) fails.push(`needs_login: expected exactly one banner with the reauth action, found ${open.length} banners`);
      else {
        const target = await page.evaluate(`(${reauthClick})()`);
        if (target !== "/config/integrations/integration/artframe_studio") fails.push(`needs_login: the reauth action opened ${target}, not the integration's reauth page`);
      }
    } else if (reauth.length) fails.push("the reauth banner shows although the app connection does not need a login");
    return fails;
  },
};
