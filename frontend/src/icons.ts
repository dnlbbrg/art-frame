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
host.customIcons[ICON_PREFIX] = artframeIcons;
