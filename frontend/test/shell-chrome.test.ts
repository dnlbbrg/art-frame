// @vitest-environment happy-dom
// Shared chrome of the shell: the theme hint line, the one neutral focus style, the strip the
// delivery dock keeps free and the tooltip in the top layer.
import { ContextProvider } from "@lit/context";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { AfThemeHint, hintAllowedOn, openThemeSetup } from "../src/components/af-theme-hint";
import { AfField } from "../src/components/af-fields";
import { AfTooltip } from "../src/components/af-tooltip";
import { MODAL_EVENT, sizeContext } from "../src/data/layout";
import { storeContext } from "../src/data/store";
import { THEME_HINT_KEY } from "../src/data/theme-hint";
import { setLanguage, t } from "../src/i18n";
import { parseRoute } from "../src/nav";
import { baseStyles } from "../src/styles/base";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const HA = { themes: { theme: "default" } };

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

describe("theme hint: where the line may show", () => {
  const cases: [string, boolean, boolean][] = [
    ["/wall", false, true],
    ["/frames", false, true],
    ["/library", false, true],
    ["/library/album/a1", false, true],
    ["/schedules", false, true],
    ["/activity", false, true],
    ["/settings", false, true],
    // focused modes: never
    ["/library/image/img-1", false, false],
    ["/library/image/img-1/studio", false, false],
    ["/frames/AA0000000001", false, false],
    ["/onboarding", false, false],
    // a view that hides the chrome (wall edit mode, selection mode)
    ["/wall", true, false],
    ["/library", true, false],
  ];
  it.each(cases)("%s (chrome hidden: %s) -> %s", (path, hidden, allowed) => {
    expect(hintAllowedOn(parseRoute(path), hidden)).toBe(allowed);
  });
});

describe("theme hint: the shell keeps it out of focused modes", () => {
  const shell = (path: string, hiddenNav = 0, focusMode = 0) => {
    const panel = new ArtframeStudioPanel();
    Object.assign(panel as unknown as Record<string, unknown>, { path, hiddenNav, focusMode });
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: panel.store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    document.body.append(host);
    render((panel as unknown as { render(): unknown }).render(), host);
    return host;
  };
  const suppressed = (host: HTMLElement) => (host.querySelector("af-theme-hint") as AfThemeHint).suppressed;

  it.each([
    ["/library/image/img-1/studio", 0, 1, true],
    ["/library/image/img-1/studio", 0, 0, true],
    ["/library/image/img-1", 0, 0, true],
    ["/frames/AA0000000001", 0, 0, true],
    ["/wall", 1, 0, true],
    ["/wall", 0, 0, false],
    ["/frames", 0, 0, false],
  ] as const)("%s (hidden nav %i, focus %i): suppressed %s", (path, hiddenNav, focus, expected) => {
    expect(suppressed(shell(path, hiddenNav, focus))).toBe(expected);
  });

  it("main takes no part in the dock: no class, no padding, no custom property that flips with the page", () => {
    for (const path of ["/frames", "/wall", "/frames/AA0000000001"]) expect(shell(path).querySelector("main")?.className).toBe("");
    const css = (ArtframeStudioPanel.styles as unknown as { cssText: string }[]).map((s) => s.cssText).join("\n");
    expect(css).not.toMatch(/main[^{]*\{[^}]*(dock|padding-bottom)/);
  });
});

describe("theme hint: one compact line, remembered dismissal", () => {
  beforeEach(() => setLanguage("de"));
  const mount = async (props: Partial<AfThemeHint> = {}) => {
    const el = document.createElement("af-theme-hint") as AfThemeHint;
    Object.assign(el, { hass: HA, ...props });
    document.body.append(el);
    await el.updateComplete;
    return el;
  };
  const line = (el: AfThemeHint) => el.shadowRoot!.querySelector(".line");

  it("is one line: icon, short text, one action, a dismiss icon, no banner and no second button", async () => {
    const el = await mount();
    const l = line(el)!;
    expect(l).toBeTruthy();
    expect(el.shadowRoot!.querySelector("af-banner")).toBeNull();
    expect(l.querySelector("af-icon")).toBeTruthy();
    expect(l.querySelector(".text")?.textContent).toBe("Die Seitenleiste ist noch blau.");
    expect(l.querySelectorAll("button")).toHaveLength(1);
    expect(l.querySelector("button.take")?.textContent).toBe("Thema übernehmen");
    expect(l.querySelector("af-icon-button")?.getAttribute("icon")).toBe("close");
    expect(l.querySelector("af-icon-button")?.getAttribute("label")).toBe("Nicht jetzt");
    expect(l.querySelector("af-button")).toBeNull();
  });

  it("narrow: the short sentence without the icon, so the line never cuts its text", async () => {
    const el = await mount({ size: "narrow" });
    const l = line(el)!;
    expect(l.querySelector(".text")?.textContent).toBe("Die Seitenleiste ist noch blau.");
    expect(l.querySelector("af-icon")).toBeNull();
    expect(l.querySelector("button.take")?.textContent).toBe("Thema übernehmen");
    expect(l.querySelector("af-icon-button")).toBeTruthy();
  });

  it("English copy", async () => {
    setLanguage("en");
    const wide = line(await mount())!;
    expect(wide.querySelector(".text")?.textContent).toBe("The sidebar is still blue.");
    expect(wide.querySelector("button.take")?.textContent).toBe("Use the theme");
    expect(wide.querySelector("af-icon-button")?.getAttribute("label")).toBe("Not now");
    expect(line(await mount({ size: "narrow" }))!.querySelector(".text")?.textContent).toBe("The sidebar is still blue.");
  });

  it("sits on its own raised surface with a hairline", () => {
    const css = cssOf(AfThemeHint.styles);
    const rule = /\.line \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/background: var\(--af-surface-raised\)/);
    expect(rule).toMatch(/border-bottom: var\(--af-border\)/);
  });

  it("wide: the sentence does not wrap", () => {
    const text = /\.text \{([^}]*)\}/.exec(cssOf(AfThemeHint.styles))?.[1] ?? "";
    expect(text).toMatch(/white-space: nowrap/);
  });

  it("narrow: the whole sentence wraps to at most two lines and is never clipped", async () => {
    const css = cssOf(AfThemeHint.styles);
    const narrow = /:host\(\[size="narrow"\]\) \.text \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(narrow).toMatch(/white-space: normal/);
    expect(narrow).toMatch(/text-overflow: clip/);
    expect(narrow).toMatch(/overflow: visible/);
    expect(narrow).not.toMatch(/line-clamp|max-height|overflow: hidden/);
    // no layout engine here: the rendered sentence (both languages) must stay short enough for two lines
    // beside the link and the close button at 390 px (about 20 characters per line at the meta size)
    for (const lang of ["de", "en"] as const) {
      setLanguage(lang);
      const shown = line(await mount({ size: "narrow" }))!.querySelector(".text")!.textContent!;
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.length).toBeLessThanOrEqual(40);
    }
  });

  it("'Nicht jetzt' hides it and the answer survives a reload", async () => {
    const el = await mount();
    (line(el)!.querySelector("af-icon-button") as HTMLElement).click();
    await el.updateComplete;
    expect(line(el)).toBeNull();
    expect(localStorage.getItem(THEME_HINT_KEY)).toBe("later");
    el.remove();
    // a new panel load reads the stored answer
    const again = await mount();
    expect(line(again)).toBeNull();
  });

  it("without an answer it comes back after a reload", async () => {
    (await mount()).remove();
    expect(line(await mount())).toBeTruthy();
  });

  it("suppressed: no line, but the dialog still opens on request (a row in Einstellungen)", async () => {
    const el = await mount({ suppressed: true });
    expect(line(el)).toBeNull();
    openThemeSetup();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector("af-sheet")?.hasAttribute("open")).toBe(true);
  });

  it("after a dismissal the dialog still opens on request", async () => {
    localStorage.setItem(THEME_HINT_KEY, "later");
    const el = await mount();
    expect(line(el)).toBeNull();
    openThemeSetup();
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector("af-sheet")?.hasAttribute("open")).toBe(true);
  });

  it("'Thema übernehmen' opens the dialog and the line gives way to it", async () => {
    const el = await mount();
    (line(el)!.querySelector("button.take") as HTMLButtonElement).click();
    await el.updateComplete;
    expect(line(el)).toBeNull();
    expect(el.shadowRoot!.querySelector("af-sheet")?.hasAttribute("open")).toBe(true);
  });
});

describe("one focus style for the whole panel: neutral ink, never red", () => {
  const decl = (css: string, name: string) => [...css.matchAll(new RegExp(`${name}:\\s*([^;]+);`, "g"))].map((m) => m[1]!.trim());

  it("the focus colour is the strong neutral in light and dark, never the accent", () => {
    expect(decl(tokens, "--af-focus")).toEqual(["var(--af-strong)"]);
  });

  it("the ring is 2 px on a surface gap, with no halo or glow", () => {
    const ring = decl(tokens, "--af-focus-ring");
    expect(ring).toEqual(["0 0 0 2px var(--af-surface-raised), 0 0 0 4px var(--af-focus)"]);
    expect(tokens).not.toMatch(/--af-focus-halo/);
  });

  it("keeps the ring on keyboard focus only (focus-visible), never on pointer focus", () => {
    const css = cssOf(baseStyles);
    expect(css).toMatch(/:focus \{\s*outline: none;\s*\}/);
    expect(css).toMatch(/:focus-visible \{[^}]*outline: var\(--af-rule-w\) solid var\(--af-focus\)/);
  });

  it("a focused field draws a 2 px ink border, no red and no halo; a real error stays red", () => {
    const css = cssOf(AfField.styles);
    const focus = /\.box:focus-within \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(focus).toMatch(/border-color: var\(--af-focus\)/);
    expect(focus).toMatch(/box-shadow: inset 0 0 0 var\(--af-line-w\) var\(--af-focus\)/);
    expect(css).not.toMatch(/focus-halo|--af-accent/);
    expect(css).toMatch(/:host\(\[error\]\) \.box:focus-within \{[^}]*box-shadow: inset 0 0 0 var\(--af-line-w\) var\(--af-danger\)/);
  });
});

describe("tooltip in the top layer", () => {
  it("opens its tip as a manual popover, so no page stacking context or toolbar hides it", async () => {
    const shown: string[] = [];
    const proto = HTMLElement.prototype as unknown as { showPopover?: () => void };
    const had = proto.showPopover;
    proto.showPopover = function (this: HTMLElement) {
      shown.push(this.className);
    };
    const mm = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    try {
      const tip = document.createElement("af-tooltip") as AfTooltip;
      tip.text = "Bearbeiten";
      document.body.append(tip);
      await tip.updateComplete;
      tip.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
      await new Promise((r) => setTimeout(r, 650));
      await tip.updateComplete;
      const el = tip.shadowRoot!.querySelector(".tip");
      expect(el?.getAttribute("popover")).toBe("manual");
      expect(shown).toContain("tip");
    } finally {
      window.matchMedia = mm;
      if (had) proto.showPopover = had;
      else delete proto.showPopover;
    }
  });

  it("resets the popover defaults (inset, margin, border) so the computed position holds", () => {
    const rule = /\.tip \{([^}]*)\}/.exec(cssOf(AfTooltip.styles))?.[1] ?? "";
    expect(rule).toMatch(/inset: 0 auto auto 0/);
    expect(rule).toMatch(/margin: 0/);
    expect(rule).toMatch(/border: 0/);
  });
});

describe("theme hint copy", () => {
  it("the narrow and the wide hint say the same sentence", () => {
    for (const lang of ["de", "en"] as const) {
      setLanguage(lang);
      expect(t("theme.hintShort")).toBe(t("theme.hint"));
    }
  });
});

describe("shell chrome counters", () => {
  it("start from zero again when the panel element is attached anew", () => {
    const panel = new ArtframeStudioPanel();
    document.body.append(panel);
    const lower = (detail: boolean) => panel.dispatchEvent(new CustomEvent("af-chrome-hide", { detail }));
    lower(true);
    panel.dispatchEvent(new CustomEvent(MODAL_EVENT, { detail: 1 }));
    expect(panel).toMatchObject({ hiddenNav: 1, modals: 1 });
    // the children disconnect after the shell dropped its listeners, so their lowering never arrives
    panel.remove();
    expect(panel).toMatchObject({ hiddenNav: 0, modals: 0, focusMode: 0 });
    document.body.append(panel);
    lower(true);
    expect(panel).toMatchObject({ hiddenNav: 1 });
  });
});
