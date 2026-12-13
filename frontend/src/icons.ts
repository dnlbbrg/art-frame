/**
 * Registers the `artframe` icon set with Home Assistant (window.customIcons), so the sidebar can
 * show `artframe:mark`. Loaded on every HA page through frontend.add_extra_js_url, kept tiny.
 */
import { BRAND_MARK_PATH, ICON_PREFIX, MARK_ICON } from "./brand/mark";

interface CustomIcon {
  path: string;
}

interface CustomIconSet {
  getIcon(name: string): Promise<CustomIcon>;
  getIconList(): Promise<{ name: string }[]>;
}

export const artframeIcons: CustomIconSet = {
  getIcon: async (name) => ({ path: name === MARK_ICON ? BRAND_MARK_PATH : "" }),
  getIconList: async () => [{ name: MARK_ICON }],
};

const host = window as unknown as { customIcons?: Record<string, CustomIconSet> };
host.customIcons ??= {};

/** True when this module added the set, false when the extra JS url had registered it already. */
export const registeredNow = host.customIcons[ICON_PREFIX] === undefined;
host.customIcons[ICON_PREFIX] = artframeIcons;

interface HaIconElement extends HTMLElement {
  icon?: string;
  updateComplete: Promise<unknown>;
  _legacy?: boolean;
}

function* haIcons(root: ParentNode): Generator<HaIconElement> {
  for (const el of root.querySelectorAll("*")) {
    if (el.localName === "ha-icon") yield el as HaIconElement;
    if (el.shadowRoot) yield* haIcons(el.shadowRoot);
  }
}

/**
 * Makes ha-icon elements that already rendered `artframe:*` draw it. ha-icon resolves a prefix once, when
 * `icon` changes (src/components/ha-icon.ts), and an unknown prefix leaves it in its legacy iron-icon state,
 * which it never leaves on its own. Home Assistant has no event or API for a late iconset, so this clears that
 * flag and sets `icon` again. shortcut: reaches into a private ha-icon field, drop it when HA re-resolves itself.
 */
export async function refreshArtframeIcons(root: ParentNode = document): Promise<void> {
  for (const el of [...haIcons(root)]) {
    const name = el.icon;
    if (!name?.startsWith(`${ICON_PREFIX}:`)) continue;
    el._legacy = false;
    el.icon = undefined;
    await el.updateComplete;
    el.icon = name;
  }
}
