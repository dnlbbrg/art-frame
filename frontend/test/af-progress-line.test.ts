// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfProgressLine } from "../src/components/af-progress-line";
import "../src/components/af-progress-line";

const made: AfProgressLine[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function line(text: string, value?: number | null): Promise<AfProgressLine> {
  const el = document.createElement("af-progress-line") as AfProgressLine;
  el.text = text;
  if (value !== undefined) el.value = value;
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = AfProgressLine.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-progress-line", () => {
  it("keeps the sweep and role status while the value is null or unset", async () => {
    for (const el of [await line("Lädt"), await line("Lädt", null)]) {
      const root = el.shadowRoot!;
      expect(root.querySelector("[role=status]")).not.toBeNull();
      expect(root.querySelector("[role=progressbar]")).toBeNull();
      expect(root.querySelector(".line.determinate")).toBeNull();
    }
  });

  it("is a progressbar with the percent and the words as its value text when a value is set", async () => {
    const el = await line("Speichert Fotos kleiner: 32 von 128", 0.25);
    const bar = el.shadowRoot!.querySelector("[role=progressbar]")!;
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(bar.getAttribute("aria-valuenow")).toBe("25");
    expect(bar.getAttribute("aria-valuetext")).toBe("Speichert Fotos kleiner: 32 von 128");
    expect(el.shadowRoot!.querySelector("[role=status]")).toBeNull();
  });

  it("rounds the percent and keeps the value inside 0 to 1", async () => {
    const el = await line("x", 0.3333);
    expect(el.shadowRoot!.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("33");
    el.value = 4;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("100");
    expect(el.shadowRoot!.querySelector<HTMLElement>(".line")!.style.getPropertyValue("--fill")).toBe("1");
  });

  it("fills from the start with a transform that changes only the transform, and none under reduced motion", () => {
    expect(css).toMatch(/\.line\.determinate::after \{[^}]*animation: none[^}]*transform: scaleX\(var\(--fill\)\)[^}]*transform-origin: left center[^}]*transition: transform var\(--af-dur-state\)/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{.*\.line\.determinate::after \{ transition: none;/);
  });
});
