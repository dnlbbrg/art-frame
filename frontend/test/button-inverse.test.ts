// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfButton } from "../src/components/af-button";
import "../src/components/af-button";

const made: AfButton[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function button(set: Partial<AfButton>): Promise<AfButton> {
  const el = document.createElement("af-button") as AfButton;
  Object.assign(el, set);
  el.textContent = "Warum?";
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}

const css = AfButton.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-button expanded", () => {
  it("puts aria-expanded on the real button, and leaves it off without the property", async () => {
    const el = await button({ variant: "link", expanded: "false" });
    const inner = el.shadowRoot!.querySelector("button")!;
    expect(inner.getAttribute("aria-expanded")).toBe("false");
    el.expanded = "true";
    await el.updateComplete;
    expect(inner.getAttribute("aria-expanded")).toBe("true");
    expect(el.getAttribute("expanded")).toBe("true");
    expect((await button({ variant: "link" })).shadowRoot!.querySelector("button")!.hasAttribute("aria-expanded")).toBe(false);
  });
});

describe("af-button inverse", () => {
  it("reflects the attribute and draws every form from the inverse tokens, never a raw mix", async () => {
    const el = await button({ variant: "quiet", inverse: true });
    expect(el.hasAttribute("inverse")).toBe(true);
    expect(css).toMatch(/\[inverse\]\[variant="quiet"\]\) \.btn \{ color: var\(--af-inverse-quiet\)/);
    expect(css).toMatch(/\[inverse\]:is\(\[variant="destructive-quiet"\], \[variant="danger-quiet"\]\)\) \.btn \{ color: var\(--af-inverse-danger\)/);
    expect(css).toMatch(/\[inverse\]:is\(\[variant="primary"\], \[variant="send"\]\)\) \.btn \{ background-color: var\(--af-text-on-inverse\); color: var\(--af-surface-inverse\)/);
    expect(css).toMatch(/background-color: var\(--af-inverse-go-hover\)/);
    expect(css).toMatch(/background-color: var\(--af-inverse-go-pressed\)/);
    expect(css).toMatch(/:host\(\[inverse\]\) \{ --af-focus: var\(--af-text-on-inverse\)/);
    expect(css).not.toMatch(/color-mix/);
  });
});
