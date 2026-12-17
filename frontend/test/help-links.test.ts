// @vitest-environment happy-dom
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { HELP, helpUrl, type HelpKey } from "../src/data/help";
import { setLanguage } from "../src/i18n";
import "../src/components/af-help";
import type { AfHelp } from "../src/components/af-help";

const ROOT = join(__dirname, "..", "..");
const SRC = join(__dirname, "..", "src");
const KEYS = Object.keys(HELP) as HelpKey[];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(ts|css)$/.test(name) ? [path] : [];
  });
}

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens. */
function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

describe("help links", () => {
  afterEach(() => setLanguage("en"));

  it("uses every contract key in the panel or in the setup and repair texts", () => {
    const code = files(SRC)
      .filter((f) => !f.endsWith(join("data", "help.ts")))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    // the setup and repair texts take their links as placeholders whose values live in help_links.py
    const links = readFileSync(join(ROOT, "custom_components/artframe_studio/help_links.py"), "utf8");
    const unused = KEYS.filter((k) => !code.includes(`"${k}"`) && !links.includes(`"${helpUrl(k, "de")}"`) && !links.includes(`"${helpUrl(k, "en")}"`));
    expect(unused).toEqual([]);
  });

  it("sends German readers to alles-automatisch.de/lernen", () => {
    for (const k of KEYS) expect(helpUrl(k, "de")).toMatch(/^https:\/\/alles-automatisch\.de\/lernen\//);
  });

  it("opens the guide family on alles-automatisch.de/lernen/art-frame-studio in German and the README elsewhere", () => {
    expect(helpUrl("help.home", "de")).toBe("https://alles-automatisch.de/lernen/art-frame-studio");
    for (const k of KEYS) expect(helpUrl(k, "de"), k).toMatch(/^https:\/\/alles-automatisch\.de\/lernen\/art-frame-studio(-[a-z-]+)?(#[a-z0-9-]+)?$/);
    for (const lang of ["en", "fr"] as const) expect(helpUrl("help.home", lang as "en")).toBe("https://github.com/dnlbbrg/art-frame-studio");
  });

  it("points every English link at a heading that exists in the README", () => {
    const anchors = new Set(
      readFileSync(join(ROOT, "README.md"), "utf8")
        .split("\n")
        .filter((l) => /^#{1,6} /.test(l))
        .map((l) => slug(l.replace(/^#+ /, ""))),
    );
    for (const k of KEYS) {
      const url = helpUrl(k, "en");
      expect(url.startsWith("https://github.com/dnlbbrg/art-frame-studio")).toBe(true);
      const anchor = url.split("#")[1];
      if (anchor !== undefined) expect(anchors, `${k} -> #${anchor}`).toContain(anchor);
    }
  });

  it("links the translations to the German pages in German and to the README in English", () => {
    const read = (l: string): string => readFileSync(join(ROOT, "custom_components/artframe_studio/translations", `${l}.json`), "utf8");
    const links = readFileSync(join(ROOT, "custom_components/artframe_studio/help_links.py"), "utf8");
    const table = (name: string): string => links.slice(links.indexOf(`${name}: Final`), links.indexOf("}", links.indexOf(`${name}: Final`)));
    for (const l of ["de", "en"]) {
      expect(read(l)).toContain("]({help_");
      expect(read(l)).not.toMatch(/\]\(https:/);
    }
    expect(table("_HELP_DE")).toContain('"https://alles-automatisch.de/lernen/art-frame-studio');
    expect(table("_HELP_DE")).not.toContain('"https://github.com/dnlbbrg/art-frame-studio#');
    expect(table("_HELP_EN")).toContain('"https://github.com/dnlbbrg/art-frame-studio#');
    expect(table("_HELP_EN")).not.toContain('"https://alles-automatisch.de/');
  });

  it("follows the panel language: German page for de, README anchor otherwise", async () => {
    setLanguage("de");
    expect(helpUrl("help.sleep")).toBe("https://alles-automatisch.de/lernen/art-frame-studio-diashows#ruhezeiten");
    const el = document.createElement("af-help") as AfHelp;
    el.topic = "help.sleep";
    document.body.append(el);
    await el.updateComplete;
    const link = (): HTMLAnchorElement => el.shadowRoot!.querySelector("a")!;
    expect(link().href).toBe("https://alles-automatisch.de/lernen/art-frame-studio-diashows#ruhezeiten");
    expect(link().target).toBe("_blank");
    expect(link().rel).toContain("noopener");
    expect(link().getAttribute("aria-label")).toContain("alles-automatisch.de");
    setLanguage("en");
    await el.updateComplete;
    expect(link().href).toBe("https://github.com/dnlbbrg/art-frame-studio#sleep-times");
    expect(link().getAttribute("aria-label")).toContain("README");
    el.remove();
  });
});
