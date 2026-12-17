// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfChip } from "../src/components/af-chip";
import "../src/components/af-chip";

const made: AfChip[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function chip(attrs: Record<string, string> = {}, text = "Gesperrt"): Promise<AfChip> {
  const el = document.createElement("af-chip") as AfChip;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.textContent = text;
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = AfChip.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-chip", () => {
  it("has square corners, the chip height and caption type, never a pill", () => {
    expect(css).toMatch(/:host \{[^}]*height: var\(--af-chip-height\)[^}]*border-radius: var\(--af-radius-sm\)[^}]*font: var\(--af-type-caption\)/);
    expect(css).not.toMatch(/999|--af-radius-round/);
  });

  it("shows an icon, else the tone square when `mark` is set, else only the word", async () => {
    const icon = await chip({ icon: "lock" });
    expect(icon.shadowRoot!.querySelector("af-icon")!.getAttribute("name")).toBe("lock");
    const mark = await chip({ mark: "", tone: "success" });
    expect(mark.shadowRoot!.querySelector(".swatch")).not.toBeNull();
    expect(mark.getAttribute("tone")).toBe("success");
    const plain = await chip();
    expect(plain.shadowRoot!.querySelector("af-icon, .swatch")).toBeNull();
    expect(plain.textContent).toBe("Gesperrt");
  });

  it("sits on the scrim plate on a picture and takes the sending ink for its tone", () => {
    expect(css).toMatch(/:host\(\[on-image\]\) \{[^}]*background: var\(--af-on-image-scrim\)/);
    expect(css).toMatch(/:host\(\[tone="sending"\]\) \{ --tone: var\(--af-sending\)/);
  });
});
