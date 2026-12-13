// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Sets = Record<string, { getIcon(n: string): Promise<{ path: string }> }>;
const win = window as unknown as { customIcons?: Sets };

/** Stands in for ha-icon: legacy until its icon is set while the prefix is known (the real one never leaves legacy). */
function fakeHaIcon(icon: string): HTMLElement & { _legacy: boolean; path?: string } {
  const el = document.createElement("ha-icon") as HTMLElement & { _legacy: boolean; path?: string; updateComplete: Promise<void>; _icon?: string };
  el._legacy = true;
  el.updateComplete = Promise.resolve();
  Object.defineProperty(el, "icon", {
    get: () => el._icon,
    set: (v: string | undefined) => {
      el._icon = v;
      const set = v ? win.customIcons?.[v.split(":")[0]!] : undefined;
      if (set && !el._legacy) void set.getIcon(v!.split(":")[1]!).then((i) => (el.path = i.path));
    },
  });
  (el as unknown as { icon: string }).icon = icon;
  return el;
}

describe("late icon set", () => {
  beforeEach(() => {
    vi.resetModules();
    document.body.replaceChildren();
  });
  afterEach(() => {
    delete win.customIcons;
  });

  it("registers the set and redraws a sidebar icon inside a shadow root when the panel loads first", async () => {
    delete win.customIcons;
    const host = document.createElement("ha-sidebar");
    const shadow = host.attachShadow({ mode: "open" });
    const el = fakeHaIcon("artframe:mark");
    const other = fakeHaIcon("mdi:home");
    shadow.append(el, other);
    document.body.append(host);

    await import("../src/main");
    await vi.waitFor(() => expect(el.path).toBeTruthy());
    expect(win.customIcons!.artframe).toBeDefined();
    expect(el._legacy).toBe(false);
    expect(other._legacy).toBe(true);
  });

  it("leaves the sidebar alone when the extra js url registered the set before", async () => {
    const own = { getIcon: async () => ({ path: "M0 0" }) };
    win.customIcons = { artframe: own };
    const el = fakeHaIcon("artframe:mark");
    document.body.append(el);
    const icons = await import("../src/icons");
    expect(icons.registeredNow).toBe(false);
    await import("../src/main");
    expect(el._legacy).toBe(true);
  });
});
